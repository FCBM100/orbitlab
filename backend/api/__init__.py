"""Public entry point for the ORBITLAB HTTP service.

Two import styles are supported so the project layout in the specification
(``backend/api``) and the conventional FastAPI layout (``backend/app``) both
work:

    uvicorn app.main:app --port 8000          # from backend/
    uvicorn api:app --port 8000               # from backend/

The FastAPI instance, request schemas and helpers are re-exported from
``app.main`` so there is a single source of truth.
"""

from app.main import APP_VERSION, app

__all__ = ["app", "APP_VERSION"]
