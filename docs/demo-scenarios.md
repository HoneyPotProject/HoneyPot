# Demo Scenarios (Localhost Only)

> Run only against your own local honeypot (`127.0.0.1`).

1. **Start the management API:**
   ```bash
   uvicorn backend.main:app --host 127.0.0.1 --port 8000
   ```
2. **Start the honeypot decoy listener:**
   ```bash
   python -m scripts.run_honeypot
   ```
3. **Send harmless probe scenarios:**
   ```bash
   python -m scripts.simulate_attacks --host 127.0.0.1 --port 8080
   ```
4. **(Optional) Seed demo data for UI review:**
   ```bash
   python -m scripts.seed_demo_data
   ```
