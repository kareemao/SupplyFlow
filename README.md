Frontend: HTML5, CSS3, vanilla JavaScript
Data: Browser localStorage; sample quotations in JSON and CSV
Identity demo: Simulated OAuth 2.0 authorization code with PKCE, JWTs, and role-based access
Agent workflow: Five deterministic JavaScript functions work in sequence:
Validate — classifies requests, extracts fields, and flags missing details.
Discover — matches suppliers to requirements and shows simulated qualification checks.
Draft RFQ — builds an RFQ and prepares vendor email drafts from the validated request.
Benchmark — compares submitted pricing with illustrative market-price data.
Recommend — scores eligible quotes using fixed weights and explains the ranking for buyer review.
Runtime: Static app; no build step or package dependencies. Python’s http.server can serve it locally.
