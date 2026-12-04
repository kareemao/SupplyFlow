# SupplyFlow

SupplyFlow is a self-contained supply chain management portfolio demo. It models a procurement workflow from request intake through supplier discovery, RFQ preparation, quote comparison and human approval.

All people, suppliers, prices, qualification results and generated records are fictitious. This project is an independent demo and is not affiliated with any company.

## Features

- Role-based Requester, Buyer, Administrator and Report Viewer experiences.
- Request intake with rule-based classification, field extraction and completeness checks.
- Supplier discovery, capability matching and simulated qualification checks.
- RFQ drafting, quotation uploads, price benchmarking and explainable quote ranking.
- Budget tracking, reporting, audit history, notifications and manual approval gates.
- A simulated Entra-style sign-in flow using OAuth 2.0 authorization code with PKCE.
- Responsive interface built with plain HTML, CSS and JavaScript.

The five procurement agents are deterministic JavaScript functions; they do not call an LLM. Supplier search and market-price results are also simulated. Email actions open a pre-filled draft for the user to review; nothing is sent automatically.

## Run locally

There is no build step or package installation.

1. Open `index.html` in a modern browser, or start a local static server from this folder:

   ```sh
   python -m http.server 8080
   ```

2. Visit `http://localhost:8080`.
3. Sign in with one of the demo accounts below. The password for every account is `Demo@2026`.

| Account | Role |
|---|---|
| `thandi.mokoena@supplyflow-demo.test` | Requester |
| `pieter.vanwyk@supplyflow-demo.test` | Requester |
| `ayanda.dlamini@supplyflow-demo.test` | Buyer |
| `rajesh.naidoo@supplyflow-demo.test` | Buyer |
| `lindiwe.khumalo@supplyflow-demo.test` | Administrator |
| `johan.pretorius@supplyflow-demo.test` | Report Viewer |
| `sam.contractor_ext@supplyflow-demo.test` | Unassigned guest (blocked until assigned a role) |

Try a request as a Requester, then open a second tab as a Buyer to follow it through sourcing and evaluation. The Administrator can reset the demo data and inspect the simulated identity tenant.

## Sample workflow

1. Sign in as a Requester and open **New request**.
2. Load a sample scenario or enter a procurement need, then run the request assistant and complete any missing fields.
3. Submit the request and view it as a Buyer in a second tab.
4. Review the supplier shortlist, draft an RFQ, benchmark prices and upload sample quotes from `sample-data/quotes/`.
5. Compare the scored quotations, record a decision and complete the manual approval gates.

The quote folder includes individual JSON examples, a CSV with all sample quotes and a blank CSV template.

## Project structure

```text
app.html                 Application shell
authorize.html           Simulated identity-provider sign-in
css/                     Application and sign-in styles
js/mock-data.js          Fictitious categories, suppliers and price references
js/agents.js             Deterministic procurement workflow agents
js/mock-entra.js         Simulated tenant, OAuth flow and token helpers
js/auth.js               Client-side authentication helper
js/store.js              Browser-persisted demo API and role checks
js/views-*.js            Requester, Buyer, Admin, catalogue and report screens
sample-data/quotes/      Example quotations and CSV template
```

## Important limitations

- The application, identity provider and API run entirely in the browser; local storage is not a secure database.
- The mock tokens use a shared-secret signature and the demo passwords are not suitable for real accounts. This authentication is for demonstration only, not production security.
- There are no live ERP, supplier registry, banking, sanctions, email, or AI-service integrations.
- Price and supplier data are illustrative. The sample currently uses ZAR and region-specific industrial examples; adapt currencies, sites, supplier checks and compliance documents to your operating context.
- Agents provide decision support only. Buyers remain responsible for supplier selection and approval.

For a production implementation, replace the browser identity and data layers with server-side authentication, authorization, persistence, audit logging and approved integrations. Configure supplier qualification rules and procurement policies for the relevant organization and jurisdiction.
