# Codlumi AI

**Practice real software engineering, not just coding questions.**

Codlumi AI is an AI-powered software engineering assessment and interview preparation platform designed to bridge the gap between traditional coding practice and real-world software development.

Developers can debug existing projects, solve realistic engineering challenges, receive contextual AI feedback, practice technical interviews, and track their progress.

## Why Codlumi?

Traditional coding platforms primarily focus on isolated algorithmic problems. Real-world software engineering requires additional skills, including understanding existing codebases, debugging applications, interpreting requirements, and communicating technical decisions.

Codlumi brings these experiences into a unified practice environment.

## Features

### Real-World Engineering Assessments

- Java REST API debugging
- SQL query debugging
- React API integration challenges
- Multi-file project assessments
- Interactive Monaco code editor
- Requirement-based evaluation

### AI-Powered Learning

- AI-generated engineering challenges
- Beginner, intermediate, and advanced difficulty levels
- Context-aware debugging assistance
- Source code explanations
- Personalized hints and feedback
- Static code evaluation using Google Gemini

### Technical Interview Practice

- AI-assisted technical interviews
- Resume-based interview context
- Technical explanation practice
- Structured interview feedback
- Server-managed interview sessions
- Interview performance history

### Developer Dashboard

- Personalized practice dashboard
- Assessment history
- Performance statistics
- Daily practice streaks
- Account-specific saved drafts
- Developer profiles
- Responsive desktop and mobile experience

### Experimental Execution Infrastructure

The platform includes an experimental backend for executable assessments:

- PostgreSQL-backed job queues
- Dedicated execution and generation workers
- Generated assessment validation
- Reference and starter solution verification
- External grading logic
- Execution quotas
- Job lifecycle management
- Failure recovery and bounded retries
- Authenticated runtime communication

Public execution and verified generated assessments remain disabled pending production security approval.

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React, Vite |
| Styling | Tailwind CSS |
| Code Editor | Monaco Editor |
| Backend | Node.js, Vercel Serverless Functions |
| Database | PostgreSQL, Supabase |
| Authentication | Supabase Auth |
| Artificial Intelligence | Google Gemini API |
| Experimental Runtime | Java 21, Docker development fixtures, E2B adapter |
| Unit Testing | Node.js Test Runner |
| Browser Testing | Playwright |
| Code Quality | ESLint |
| Deployment | Vercel |
| Version Control | Git, GitHub |

## System Architecture

Codlumi separates application services, authentication, AI operations, database access, and experimental execution infrastructure.

```mermaid
flowchart TD
    A[React Client] --> B[Authenticated API Layer]
    A --> C[Supabase Authentication]
    B --> D[Google Gemini API]
    B --> E[PostgreSQL Database]
    E --> F[Generation Queue]
    E --> G[Execution Queue]
    F --> H[Generation Worker]
    G --> I[Execution Worker]
    H --> J[Artifact Validation]
    J --> E
    I --> K[Isolated Runtime Interface]
    K --> L[External Grading Logic]
    L --> E
    E --> B
```

The execution path is experimental and is not approved for public use.

## Project Structure

```text
Codlumi-AI/
├── .github/             # Repository workflows
├── api/                 # Serverless API endpoints
├── docs/                # Database setup and security documentation
├── public/              # Static assets
├── runner/              # Workers, queues and runtime infrastructure
├── scripts/             # Development utilities
├── server/              # Server-side application logic
├── src/                 # React application
├── tests/               # Unit and browser tests
├── package.json
├── playwright.config.mjs
├── vercel.json
├── vite.config.js
└── README.md
```

## API Overview

| Endpoint | Purpose |
|---|---|
| `/api/coach` | AI debugging assistance |
| `/api/evaluate` | Code evaluation |
| `/api/generate-assessment` | AI assessment generation |
| `/api/generated-assessment` | Generated assessment operations |
| `/api/complete-assessment` | Assessment completion |
| `/api/interview` | AI interview operations |
| `/api/server-interview` | Server-managed interview workflow |
| `/api/submit-execution` | Experimental execution admission |
| `/api/execution-status` | Experimental execution status |

Experimental endpoints are subject to feature flags and release restrictions.

## Security Architecture

Security is an important part of Codlumi's development.

Implemented safeguards include:

- Server-side authentication and verified user sessions
- Input validation and request-size restrictions
- Atomic API quota enforcement
- Dedicated database roles
- Least-privilege function permissions
- Execution and generation worker isolation
- Authenticated runtime transport
- Sanitized error reporting
- Fail-closed feature configuration
- Account-specific draft isolation
- Signed assessment completion results
- Automated security regression tests

Database credentials and AI API keys must remain server-side and must never be committed to version control.

For configuration details, see:

- [API Security Setup](docs/security.md)
- [Execution Security](docs/execution-security.md)
- [Runtime Deployment Requirements](docs/runtime-deployment.md)
- [Production Release Gates](docs/production-release-gates.md)

## Getting Started

### Prerequisites

- Node.js compatible with the installed Vite version
- npm
- Git
- Supabase project
- Google Gemini API key
- Vercel CLI for local API development

### Installation

```bash
git clone https://github.com/AmishaNATH2003/Codlumi-AI.git
cd Codlumi-AI
npm install
```

### Environment Configuration

Create a local `.env.local` file using the configuration required by the application.

Configure the Supabase connection and server-side Gemini credentials according to the security documentation.

Never commit `.env.local`, access tokens, database passwords, service-role keys, or AI API keys.

Keep experimental execution and generation feature flags disabled unless the corresponding release requirements have been satisfied.

### Start the Frontend (UI only)

```bash
npm run dev
```

The Vite-only server does not serve the Vercel `/api/*` functions. Use it for UI work and mocked browser tests, not live AI generation.

### Start Local API Development (recommended for AI features)

Stop any running Vite server, then run:

```bash
npm run dev:full
```

The launcher loads the project’s gitignored `.env.local` into the Vercel process and uses the Vite Supabase URL and publishable key as fallbacks for the corresponding backend variables. It runs `vercel dev` through npm, serving the frontend and API functions together without printing secrets. Follow any Vercel CLI setup prompts and open the actual URL printed by the CLI. If port 3000 is occupied, stop the previous dev server or use the new port shown in the terminal.

For static AI assessments, coaching, evaluation and interviews, no local Docker queue or E2B runner is required. Supabase must be active and Gemini credentials must be valid. Keep the experimental verified-generation and execution flags disabled unless following the documented private runtime verification procedure.

A 404 from `/api/generate-assessment` on the Vite-only server means the function is not being served. If the full server reports missing auth configuration, verify that the local environment file or Vercel Development environment contains the required Supabase credentials.

## Testing

Codlumi includes automated tests covering authentication, security, database access, worker behavior, assessment validation, grading logic, interview workflows, and browser functionality.

### Run Unit Tests

```bash
npm run test:unit
```

### Run Security Tests

```bash
npm run test:security
```

### Run Browser Tests

```bash
npx playwright install chromium
npm run test:e2e
```

### Run Build and Lint Checks

```bash
npm run lint
npm run build
```

### Run Dependency Audit

```bash
npm audit
```

### Run Standard Validation

```bash
npm run check
```

## Latest Regression Test Results

Verified locally on December 17, 2026, against application commit `7ea8093`.

| Verification | Result |
|---|---|
| Unit tests | 140 passed |
| Security tests | 9 passed, included in unit tests |
| Desktop browser tests | 6 passed |
| Mobile browser tests | 6 passed |
| Total automated tests | 152 passed |
| Failed tests | 0 |
| Production build | Passed |
| ESLint | Passed |
| npm audit | 0 reported vulnerabilities |
| Database worker permission audit | Passed for inspected permissions |

These results represent local automated verification, including mocked integrations. They do not establish complete code coverage or production runtime security.

## Current Limitations

- Public execution of arbitrary candidate code is not approved.
- Verified generated assessments remain feature-gated.
- Static AI evaluation may produce inaccurate feedback.
- Production sandbox isolation requires further verification.
- Live production integrations require additional acceptance testing.
- Large frontend bundles require further performance optimization.

## Development Roadmap

- [x] Product rebranding
- [x] AI debugging assistance
- [x] Authentication and user profiles
- [x] Practice dashboard and progress tracking
- [x] API security and quota enforcement
- [x] Database-backed worker architecture
- [x] Generated assessment validation
- [x] Automated regression testing
- [ ] Restricted SaaS release verification
- [ ] Production runtime infrastructure
- [ ] Live executable grading acceptance
- [ ] Expanded assessment library
- [ ] Performance optimization
- [ ] Subscription and billing integration

## Project Status

Codlumi AI is actively transitioning from a hackathon prototype into a production-oriented SaaS platform.

The current development focus is secure deployment, reliable engineering assessments, improved user experience, and production-ready execution infrastructure.

## Author

**Amisha Nath**

Computer Science Engineer and developer of Codlumi AI.

- [GitHub](https://github.com/AmishaNATH2003)
- [LinkedIn](https://www.linkedin.com/in/amisha-nath/)
- [Project Repository](https://github.com/AmishaNATH2003/Codlumi-AI)

---

Built to help developers become better software engineers through practical learning.

## Development Validation - December 22, 2026

- ESLint and production build passed.
- All 140 unit tests and 12 browser tests passed.
- Zero dependency vulnerabilities.
- All five live E2B Java sandbox tests passed.
- Private HTTPS runtime and live Java execution passed.
- Generation database and worker integration passed.
- Generated assessment pipeline passed.
- Reference solution scored 100% and buggy starter scored 50%.
- RLS enabled on all five private tables.
- No PUBLIC execution grants on private functions.
- All 20 SECURITY DEFINER functions use an empty search path.
- Generated execution release restriction remains intact.

### Remaining Requirements

- Live verified AI generation and grading.
- Complete database permission audit.
- Frontend bundle optimization.
- Production sandbox security approval.

Public execution remains disabled. Local validation does not constitute production approval.
