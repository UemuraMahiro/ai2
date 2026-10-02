Frontend organization

- `frontend/mock/` : Static mock UI used for manual UX verification. Contains HTML/CSS/JS only; no backend.
- `frontend/app/` : Future SPA or production frontend (currently empty). Use this folder for production-ready assets.

To run the mock UI with the local API server, start the Flask app and open http://127.0.0.1:5000/
