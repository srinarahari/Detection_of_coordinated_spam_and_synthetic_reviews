# FedReview Guard (Python + Django + SQLite)

Final-year project: **Federated Detection of Coordinated Spam and Synthetic Reviews with Explainable Graph Signals**.

## Run Locally in Visual Studio / VS Code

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

## Verify Standalone Algorithm Module

You can test `detector/algorithms.py` directly without Django:

```bash
python -c "from detector.sample_data import SAMPLE_YELP_CSV; from detector.csv_validator import validate_and_parse_csv; from detector.algorithms import run_federated_detection; rows, errs = validate_and_parse_csv(SAMPLE_YELP_CSV); print(run_federated_detection(rows)['evaluation'])"
```
