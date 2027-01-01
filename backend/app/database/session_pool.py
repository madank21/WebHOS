import logging
import secrets
import threading
import time
from typing import Dict, Optional
import psycopg
from psycopg.rows import dict_row
from fastapi import HTTPException, status
from app.config import settings

logger = logging.getLogger(__name__)
INVALID_CREDENTIALS_MESSAGE = "Invalid username or password."

class UserSession:
    def __init__(self, username: str, staff_id: str, role: str, ward_id: Optional[int], first_name: str, last_name: str, raw_password: str):
        self.session_id: str = secrets.token_urlsafe(32)
        self.csrf_token: str = secrets.token_urlsafe(32)
        self.username: str = username
        self.staff_id: str = staff_id
        self.role: str = role
        self.ward_id: Optional[int] = ward_id
        self.first_name: str = first_name
        self.last_name: str = last_name
        self.created_at: float = time.monotonic()
        self.last_accessed: float = self.created_at
        self._password: str = raw_password

    def get_connection(self) -> psycopg.Connection:
        """
        Opens a dedicated PostgreSQL connection under this specific user's SCRAM-SHA-256 credentials.
        Injects the transaction-local encryption key.
        """
        self.last_accessed = time.monotonic()
        conn = psycopg.connect(
            host=settings.PGHOST,
            port=settings.PGPORT,
            dbname=settings.PGDATABASE,
            user=self.username,
            password=self._password,
            row_factory=dict_row,
            autocommit=False
        )
        # Set transaction-local key for pgcrypto
        with conn.cursor() as cur:
            cur.execute(
                "SELECT set_config('app.encryption_key', %s, false)",
                (settings.HOSPITAL_DATA_KEY.get_secret_value(),)
            )
        conn.commit()
        return conn

class SessionRegistry:
    def __init__(self):
        self._sessions: Dict[str, UserSession] = {}
        self._lock = threading.Lock()

    def create_session(self, username: str, password: str) -> UserSession:
        """
        Authenticates credentials directly against PostgreSQL via SCRAM-SHA-256.
        """
        try:
            # Test direct PostgreSQL authentication
            with psycopg.connect(
                host=settings.PGHOST,
                port=settings.PGPORT,
                dbname=settings.PGDATABASE,
                user=username,
                password=password,
                row_factory=dict_row
            ) as test_conn:
                with test_conn.cursor() as cur:
                    cur.execute("""
                        SELECT staff_id, first_name, last_name, role, ward_id 
                        FROM staff 
                        WHERE database_username = current_user
                        LIMIT 1;
                    """)
                    staff_data = cur.fetchone()
                    if not staff_data:
                        raise HTTPException(
                            status_code=status.HTTP_401_UNAUTHORIZED,
                            detail=INVALID_CREDENTIALS_MESSAGE
                        )
                    
                    user_session = UserSession(
                        username=username,
                        staff_id=str(staff_data["staff_id"]),
                        role=staff_data["role"],
                        ward_id=staff_data["ward_id"],
                        first_name=staff_data["first_name"],
                        last_name=staff_data["last_name"],
                        raw_password=password
                    )
                    with self._lock:
                        self._sessions[user_session.session_id] = user_session
                    return user_session

        except psycopg.errors.InvalidPassword:
            logger.info("PostgreSQL rejected a login attempt.")
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=INVALID_CREDENTIALS_MESSAGE
            ) from None
        except psycopg.errors.InvalidAuthorizationSpecification:
            logger.info("PostgreSQL rejected a login attempt.")
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=INVALID_CREDENTIALS_MESSAGE
            ) from None
        except psycopg.OperationalError:
            logger.error("PostgreSQL was unavailable during a login attempt.")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Sign-in is temporarily unavailable."
            ) from None

    def get_session(self, session_id: str) -> Optional[UserSession]:
        now = time.monotonic()
        with self._lock:
            session = self._sessions.get(session_id)
            if session:
                if now - session.last_accessed > settings.SESSION_IDLE_TIMEOUT_SECONDS:
                    self._sessions.pop(session_id, None)
                    return None
                session.last_accessed = now
                return session
        return None

    def terminate_session(self, session_id: str):
        with self._lock:
            self._sessions.pop(session_id, None)

session_registry = SessionRegistry()
