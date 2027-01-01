# NUCLEUS X — Fusion Simulation & Scientific Discovery Engine

<p align="center">
  <img src="https://img.shields.io/badge/NUCLEUS%20X-FUSION%20SIMULATION-black?style=for-the-badge" />
  <img src="https://img.shields.io/badge/OPEN%20SOURCE-MIT-success?style=for-the-badge" />
  <img src="https://img.shields.io/badge/ENGINE-DETERMINISTIC-blue?style=for-the-badge" />
</p>

**NUCLEUS X** is an experimental fusion-reactor simulation and scientific discovery platform designed to explore reactor configurations, run computational experiments, evaluate results, and maintain an evidence-based research history.

The project combines a 3D reactor visualization, numerical plasma-fusion models, a multi-colony computational hive engine, specialist evaluation systems, and a persistent scientific discovery ledger.

The goal is to create an extensible environment where computational agents can explore reactor-design parameters, compare simulation outcomes, test hypotheses, and document findings.

> NUCLEUS X is a simulation and research platform. Its outputs are not experimental proof, engineering certification, or authorization for real-world reactor operation.

---

## Core Features

### 1. Interactive 3D Fusion Laboratory

Explore a visual reactor environment with simulation-driven parameters and live numerical displays.

Features include:

- Interactive 3D reactor visualization.
- Plasma and magnetic-field visualization.
- Temperature and fusion-performance monitoring.
- Simulation playback.
- Reactor parameter visualization.
- Live simulation metrics.

### 2. Deterministic Hive Engine

NUCLEUS X includes a computational hive designed to explore reactor configurations through repeated numerical experiments.

The initial population consists of 1,000 bots distributed across 10 colonies:

| Role | Bots per colony | Total |
|---|---:|---:|
| Workers | 70 | 700 |
| Scouts | 10 | 100 |
| Analysts | 15 | 150 |
| Managers | 5 | 50 |
| **Total** | **100** | **1,000** |

The engine includes:

- Seeded random-number generation.
- Parameter-space exploration.
- Adaptive search behavior.
- Colony-level optimization.
- Candidate evaluation.
- Manager-controlled population evolution.
- Experiment tracking.
- Reproducible computational cycles.

The core hive optimization and discovery pipeline use deterministic computational logic rather than language-model calls.

### 3. Scientific Simulation

The project contains numerical models for exploring simplified plasma and fusion behavior.

Tracked quantities include:

- Plasma temperature.
- Plasma density.
- Fusion power.
- Alpha heating.
- Bremsstrahlung radiation.
- Energy losses.
- Energy confinement time.
- Plasma gain (Q).
- Pressure and beta.
- Triple product.
- Energy-balance residuals.

The current implementation includes simplified zero-dimensional modeling and engineering-screening calculations.

### 4. Six-Specialist Review System

Every candidate can be evaluated through six computational specialist roles:

- Plasma AI
- Fusion AI
- Magnetic AI
- Physics AI
- Experiment AI
- Research AI

Their review process checks numerical consistency, simulation constraints, candidate parameters, and supported experimental directions.

These specialist labels represent software evaluation roles, not independent physical experiments or validated scientific institutions.

### 5. Scientific Discovery Engine

The discovery pipeline evaluates simulation data through a structured process:

1. Observation.
2. Hypothesis generation.
3. Controlled counterfactual testing.
4. Uncertainty estimation.
5. Independent numerical reproduction.
6. Adversarial challenge.
7. Evidence evaluation.

The discovery ledger can record:

- Equations.
- Anomalies.
- Causal hypotheses.
- Model limitations.
- Evidence classifications.
- Assumptions and conditions.
- Related variables and discoveries.

Results are classified according to their available evidence. Simulation results must not be confused with experimentally validated discoveries.

### 6. Research Reports & Exports

The project supports scientific reporting and data export.

Available capabilities include:

- Experiment reports.
- Cycle summaries.
- Discovery records.
- Scientific audit information.
- CSV experiment traces.
- PDF reports.
- Downloadable Markdown reports.
- Saved experiment history.

---

## Architecture

NUCLEUS X is built around several interconnected systems:

```text
NUCLEUS X
│
├── 3D Fusion Laboratory
│   ├── Reactor Visualization
│   ├── Plasma Simulation
│   └── Live Metrics
│
├── Hive Computational Engine
│   ├── Workers
│   ├── Scouts
│   ├── Analysts
│   ├── Managers
│   ├── Colonies
│   └── Experiment Cycles
│
├── Scientific Model
│   ├── Plasma Parameters
│   ├── Fusion Calculations
│   ├── Energy Balance
│   └── Engineering Screening
│
├── Specialist Review
│   ├── Plasma
│   ├── Fusion
│   ├── Magnetic
│   ├── Physics
│   ├── Experiment
│   └── Research
│
├── Discovery Engine
│   ├── Hypotheses
│   ├── Reproduction
│   ├── Counterfactual Tests
│   └── Evidence Classification
│
└── Research Ledger
    ├── Experiment History
    ├── Discoveries
    └── Reports & Exports
```

---

## Technology Stack

The project uses:

- React 19
- TypeScript
- TanStack Start
- TanStack Router
- Vite
- Three.js
- React Three Fiber
- React Three Drei
- Recharts
- Tailwind CSS
- Radix UI
- Supabase
- Drizzle ORM
- Vitest
- jsPDF

---

## Getting Started

### Requirements

- Node.js
- Bun
- Git

### Clone the repository

```bash
git clone https://github.com/WELCOMETTMATRIX/nucleus-x.git
cd nucleus-x
```

### Install dependencies

```bash
bun install
```

### Configure environment

Create a local `.env` file using the environment configuration required by your deployment.

Never commit API keys, database credentials, access tokens, or other secrets.

### Start development

```bash
bun run dev
```

### Build for production

```bash
bun run build
```

### Run tests

```bash
bun run test
```

### Run lint checks

```bash
bun run lint
```

---

## Scientific Limitations & Responsible Use

NUCLEUS X is an experimental computational environment.

Its current simulation models do not represent a complete high-fidelity fusion-reactor design or validated physical reactor.

Important limitations include:

- Simplified zero-dimensional plasma modeling.
- No complete spatial plasma transport model.
- No full magnetohydrodynamic (MHD) solver.
- No experimental validation of the generated discoveries.
- No certified reactor engineering calculations.
- No real-world reactor actuation or control.

Higher-fidelity physics, external solver integration, experimental datasets, and engineering verification remain areas for future development.

Do not use simulation outputs as a substitute for qualified scientific review, engineering analysis, or operational safety procedures.

---

## Roadmap

- [x] Interactive 3D fusion laboratory.
- [x] Computational hive engine.
- [x] 1,000-bot initial population.
- [x] Ten computational colonies.
- [x] Reproducible experiment cycles.
- [x] Six-specialist candidate reviews.
- [x] Scientific discovery pipeline.
- [x] Persistent discovery ledger.
- [x] Scientific reporting.
- [x] PDF and CSV exports.
- [x] Numerical verification and energy-accounting checks.
- [ ] Verify unattended scheduled cycles on the published application.
- [ ] Higher-fidelity plasma transport and MHD models.
- [ ] External solver integration.
- [ ] Experimental dataset integration.
- [ ] Expanded multidisciplinary scientific modules.

---

## Open Source

NUCLEUS X is intended to support open exploration, inspection, learning, and community-driven development.

Contributions, bug reports, scientific feedback, performance improvements, and responsible research contributions are welcome.

Before contributing, review the project's license and avoid submitting credentials or confidential information.

See [LICENSE](LICENSE) for permissions and conditions.

---

## Author

**ANOMALYXIS — @WELCOMETTMATRIX**

GitHub: https://github.com/WELCOMETTMATRIX

Organization and projects: https://github.com/WELCOMETTMATRIX

---

<p align="center">
  <strong>NUCLEUS X</strong><br/>
  <em>Explore the physics. Engineer the simulation. Discover through computation.</em>
</p>
