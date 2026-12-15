# FedReview Guard (Python + Django + SQLite + JavaScript)

Final-year project: **Federated Detection of Coordinated Spam and Synthetic Reviews with Explainable Graph Signals**.

## Stack Summary
- **Backend Framework:** Python 3.11+ & Django 5 (`detector/views.py`, `detector/forms.py`, `detector/urls.py`)
- **Pure-Python ML & Graph Engine:** `detector/algorithms.py` (TF-IDF, Bipartite BFS Clustering, FedAvg, Logistic Regression, What-If Simulator)
- **Database & SQL Schema:** SQLite (`db.sqlite3`) defined via Django ORM (`detector/models.py`) and documented in `schema.sql`
- **Frontend Interactive JavaScript:** `detector/static/detector/app.js` (6-domain sample loader, HTTPS CSV import, live threshold slider, interactive SVG bipartite graph, What-If simulator, and free public AI assistant grounded in History + compact CSV summary)

## Run Locally in VS Code

```bash
cd django_project
python -m venv venv
```

Activate the virtual environment:
- **Windows (CMD):** `venv\Scripts\activate`
- **Windows (PowerShell):** `venv\Scripts\Activate.ps1`
- **Mac / Linux:** `source venv/bin/activate`

Install Django, initialize SQLite, create an Admin superuser, and run the server:

```bash
pip install -r requirements.txt
python manage.py makemigrations detector
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver
```

Open `http://127.0.0.1:8000/` in your browser (and `http://127.0.0.1:8000/admin/` for Django Admin).

## Verify Standalone Python Algorithm Module (Without Django)

```bash
python -c "from detector.sample_data import get_sample_dataset; from detector.csv_validator import validate_and_parse_csv; from detector.algorithms import run_federated_detection; ds = get_sample_dataset('multi_domain'); rows, errs = validate_and_parse_csv(ds['csv_text']); print(ds['name'], run_federated_detection(rows)['evaluation'])"
```
