# Project memory

## Product intent & audience

- RFQ (Request for Quote) e-commerce application built with Vite + React.
- Core flow: customers request custom quotes → admins respond → accepted quotes become orders.
- Exploring conversion to multi-tenant model where each business (tenant) has isolated catalog, services, delivery zones, settings, staff, quotes, and orders.
- Customers should only see data belonging to their business/tenant.

## Brand personality & voice

- Not yet established; no brand or tone guidance inferred from current context.

## Visual design & UX direction

- No specific visual or UX direction inferred yet.
- User has expressed a strong preference for real content over placeholders (no placeholder values or images).

## Decisions, constraints & rationale

- Framework: Vite + React.
- No placeholder values or images — app should use real data and assets.
- Multi-tenant conversion is feasible given existing RFQ flow; recommended staged approach:
  1. Separate data by tenant across all data areas (database-level enforcement).
  2. Add self-serve business onboarding and setup.
- Rationale: access rules and data isolation are the riskiest part; separating data first reduces risk before adding onboarding flows.

## Open questions & assumptions

- Whether to proceed with multi-tenant conversion (user asked feasibility; no decision confirmed yet).
- Database/data model changes needed for tenant isolation not yet specified.
- Tenant onboarding and signup flow design not yet discussed.
- Authentication and role model across tenants (super-admin, tenant admin, tenant staff, customer) not yet defined.
- Whether existing schema already has any tenant-like concepts or needs full restructuring.