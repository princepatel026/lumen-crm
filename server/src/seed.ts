import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import { hashPassword } from './auth.js';

export const DEMO_EMAIL = 'maya@lumen.demo';
export const DEMO_PASSWORD = 'demo1234';

type Row = Record<string, string | number | null>;

function insert(db: DatabaseSync, table: string, row: Row): void {
  const keys = Object.keys(row);
  const sql = `INSERT INTO ${table} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`;
  db.prepare(sql).run(...keys.map((key) => row[key] as SQLInputValue));
}

export function seedDatabase(db: DatabaseSync, options: { force?: boolean } = {}): boolean {
  const existing = db.prepare('SELECT COUNT(*) AS count FROM workspace').get() as { count: number } | undefined;
  if ((existing?.count ?? 0) > 0 && !options.force) return false;

  const now = new Date();
  const nowMs = now.getTime();
  const nowIso = now.toISOString();
  const DAY = 86_400_000;

  /** A date inside a month relative to now. Current/future dates are clamped to just before now. */
  const monthDate = (monthsAgo: number, day: number, hour = 15): string => {
    const y = now.getUTCFullYear();
    const m = now.getUTCMonth() - monthsAgo;
    const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const candidate = Date.UTC(y, m, Math.min(day, lastDay), hour, 0, 0, 0);
    return new Date(Math.min(candidate, nowMs - 60_000)).toISOString();
  };
  const hoursAgo = (hours: number): string => new Date(nowMs - hours * 3_600_000).toISOString();
  const daysAgo = (days: number): string => new Date(nowMs - days * DAY).toISOString();
  const future = (deltaMs: number): string => new Date(nowMs + deltaMs).toISOString();
  const futureDate = (days: number): string => new Date(nowMs + days * DAY).toISOString().slice(0, 10);

  db.exec('BEGIN');
  try {
    db.exec('DELETE FROM activities; DELETE FROM tasks; DELETE FROM deals; DELETE FROM contacts; DELETE FROM companies; DELETE FROM sessions; DELETE FROM users; DELETE FROM workspace;');

    // ---- Workspace ---------------------------------------------------------
    insert(db, 'workspace', {
      id: 1,
      name: 'Lumen Labs',
      currency: 'USD',
      monthly_target: 100_000,
      created_at: monthDate(9, 1),
      updated_at: nowIso,
    });

    // ---- Team --------------------------------------------------------------
    const users = [
      { id: 'usr_maya', name: 'Maya Chen', email: DEMO_EMAIL, role: 'owner', title: 'Head of Sales', avatar_color: 'emerald' },
      { id: 'usr_jordan', name: 'Jordan Reyes', email: 'jordan@lumen.demo', role: 'admin', title: 'Senior Account Executive', avatar_color: 'amber' },
      { id: 'usr_priya', name: 'Priya Nair', email: 'priya@lumen.demo', role: 'member', title: 'Sales Development Rep', avatar_color: 'violet' },
    ];
    for (const user of users) {
      insert(db, 'users', {
        ...user,
        password_hash: hashPassword(DEMO_PASSWORD),
        created_at: monthDate(9, 1),
      });
    }

    // ---- Companies ---------------------------------------------------------
    const companies: Row[] = [
      { id: 'cmp_halcyon', name: 'Halcyon Health', domain: 'halcyonhealth.com', industry: 'Healthcare', size: '201-500', location: 'Denver, CO', phone: '+1 (303) 555-0100', owner_id: 'usr_maya', notes: 'Regional health network with 14 clinics. Expanding patient access programs in 2027.', created_at: monthDate(8, 4) },
      { id: 'cmp_brightline', name: 'Brightline Logistics', domain: 'brightlinelogistics.com', industry: 'Logistics', size: '501-1000', location: 'Chicago, IL', phone: '+1 (312) 555-0140', owner_id: 'usr_jordan', notes: 'Freight and last-mile operator across the Midwest. Strong fit for operations tooling.', created_at: monthDate(7, 6) },
      { id: 'cmp_meridian', name: 'Meridian Bank', domain: 'meridianbank.example', industry: 'Financial Services', size: '1000+', location: 'New York, NY', phone: '+1 (212) 555-0185', owner_id: 'usr_maya', notes: 'Enterprise banking group. Long procurement cycle; security review required.', created_at: monthDate(5, 8) },
      { id: 'cmp_northwind', name: 'Northwind Retail', domain: 'northwindretail.com', industry: 'Retail', size: '501-1000', location: 'Seattle, WA', phone: '+1 (206) 555-0119', owner_id: 'usr_priya', notes: 'Specialty retailer with 180 stores nationwide.', created_at: monthDate(5, 15) },
      { id: 'cmp_atlas', name: 'Atlas Manufacturing', domain: 'atlasmfg.com', industry: 'Manufacturing', size: '201-500', location: 'Detroit, MI', phone: '+1 (313) 555-0163', owner_id: 'usr_jordan', notes: 'Precision components manufacturer modernising plant operations.', created_at: monthDate(7, 21) },
      { id: 'cmp_solace', name: 'Solace Hospitality', domain: 'solacehotels.com', industry: 'Hospitality', size: '201-500', location: 'Austin, TX', phone: '+1 (512) 555-0126', owner_id: 'usr_maya', notes: 'Boutique hotel group with 22 properties.', created_at: monthDate(4, 12) },
      { id: 'cmp_verve', name: 'Verve Fitness', domain: 'vervefitness.io', industry: 'Wellness', size: '51-200', location: 'Miami, FL', phone: '+1 (305) 555-0170', owner_id: 'usr_priya', notes: 'Fast-growing fitness franchise with 40+ studios.', created_at: monthDate(3, 3) },
      { id: 'cmp_copperleaf', name: 'Copperleaf Energy', domain: 'copperleaf.energy', industry: 'Energy', size: '1000+', location: 'Houston, TX', phone: '+1 (713) 555-0198', owner_id: 'usr_jordan', notes: 'Utility holding company investing in grid modernisation.', created_at: monthDate(5, 18) },
      { id: 'cmp_nimbus', name: 'Nimbus Cloudworks', domain: 'nimbuscloudworks.com', industry: 'Technology', size: '51-200', location: 'San Jose, CA', phone: '+1 (408) 555-0133', owner_id: 'usr_maya', notes: 'Developer tooling company scaling enterprise accounts.', created_at: monthDate(4, 22) },
      { id: 'cmp_orbit', name: 'Orbit Media Group', domain: 'orbitmedia.co', industry: 'Media', size: '51-200', location: 'Los Angeles, CA', phone: '+1 (310) 555-0152', owner_id: 'usr_priya', notes: 'Independent media and brand studio network.', created_at: monthDate(3, 19) },
      { id: 'cmp_stonebridge', name: 'Stonebridge Legal', domain: 'stonebridgelegal.com', industry: 'Legal', size: '51-200', location: 'Boston, MA', phone: '+1 (617) 555-0187', owner_id: 'usr_jordan', notes: 'Commercial law firm; evaluating an in-house build for document workflows.', created_at: monthDate(7, 11) },
      { id: 'cmp_juniper', name: 'Juniper Foods', domain: 'juniperfoods.com', industry: 'Food & Beverage', size: '201-500', location: 'Portland, OR', phone: '+1 (503) 555-0108', owner_id: 'usr_maya', notes: 'Natural foods producer with national grocery distribution.', created_at: monthDate(6, 2) },
    ];
    for (const company of companies) {
      insert(db, 'companies', { ...company, updated_at: company.created_at as string });
    }

    // ---- Contacts ----------------------------------------------------------
    const contacts: Row[] = [
      { id: 'ct_elena', first_name: 'Elena', last_name: 'Vasquez', email: 'elena.vasquez@halcyonhealth.com', phone: '+1 (303) 555-0142', title: 'VP Operations', company_id: 'cmp_halcyon', owner_id: 'usr_maya', status: 'customer', source: 'Referral', notes: 'Executive sponsor for Halcyon. Prefers concise updates before 10am MT.', created_at: monthDate(7, 15) },
      { id: 'ct_marcus', first_name: 'Marcus', last_name: 'Bell', email: 'marcus.bell@halcyonhealth.com', phone: '+1 (303) 555-0178', title: 'Director of IT', company_id: 'cmp_halcyon', owner_id: 'usr_maya', status: 'qualified', source: 'Website', notes: 'Technical evaluator. Needs SOC 2 and data residency documentation.', created_at: monthDate(0, 4) },
      { id: 'ct_priya_shah', first_name: 'Priya', last_name: 'Shah', email: 'priya.shah@brightlinelogistics.com', phone: '+1 (312) 555-0164', title: 'COO', company_id: 'cmp_brightline', owner_id: 'usr_jordan', status: 'customer', source: 'Outbound', notes: 'Champion for operations suite. Referred our team to two other operators.', created_at: monthDate(6, 10) },
      { id: 'ct_daniel', first_name: 'Daniel', last_name: 'Okafor', email: 'daniel.okafor@brightlinelogistics.com', phone: '+1 (312) 555-0191', title: 'Head of Procurement', company_id: 'cmp_brightline', owner_id: 'usr_jordan', status: 'qualified', source: 'Event', notes: 'Focused on ROI and volume pricing for the fleet rollout.', created_at: monthDate(1, 18) },
      { id: 'ct_camille', first_name: 'Camille', last_name: 'Laurent', email: 'camille.laurent@meridianbank.example', phone: '+1 (212) 555-0122', title: 'SVP, Digital', company_id: 'cmp_meridian', owner_id: 'usr_maya', status: 'qualified', source: 'Referral', notes: 'Owns digital transformation budget. Decision committee meets monthly.', created_at: monthDate(2, 12) },
      { id: 'ct_ethan', first_name: 'Ethan', last_name: 'Brooks', email: 'ethan.brooks@northwindretail.com', phone: '+1 (206) 555-0147', title: 'CFO', company_id: 'cmp_northwind', owner_id: 'usr_priya', status: 'customer', source: 'Inbound', notes: 'Economic buyer. Appreciates clear reporting on store-level performance.', created_at: monthDate(4, 2) },
      { id: 'ct_sofia', first_name: 'Sofia', last_name: 'Ramirez', email: 'sofia.ramirez@northwindretail.com', phone: '+1 (206) 555-0188', title: 'VP Merchandising', company_id: 'cmp_northwind', owner_id: 'usr_priya', status: 'lead', source: 'Website', notes: 'Downloaded the retail analytics guide. Interested in a small pilot.', created_at: monthDate(0, 5) },
      { id: 'ct_james', first_name: 'James', last_name: 'Whitfield', email: 'james.whitfield@atlasmfg.com', phone: '+1 (313) 555-0159', title: 'Plant Director', company_id: 'cmp_atlas', owner_id: 'usr_jordan', status: 'customer', source: 'Outbound', notes: 'Pragmatic operator. Wants phased rollouts tied to plant shutdown windows.', created_at: monthDate(6, 1) },
      { id: 'ct_aisha', first_name: 'Aisha', last_name: 'Bello', email: 'aisha.bello@atlasmfg.com', phone: '+1 (313) 555-0173', title: 'IT Manager', company_id: 'cmp_atlas', owner_id: 'usr_jordan', status: 'qualified', source: 'Website', notes: 'Evaluating claims workflow automation. Security questionnaire in progress.', created_at: monthDate(0, 7) },
      { id: 'ct_noah', first_name: 'Noah', last_name: 'Kim', email: 'noah.kim@solacehotels.com', phone: '+1 (512) 555-0130', title: 'General Manager', company_id: 'cmp_solace', owner_id: 'usr_maya', status: 'customer', source: 'Referral', notes: 'Strong advocate. Wants loyalty program live before the spring travel season.', created_at: monthDate(3, 3) },
      { id: 'ct_isabella', first_name: 'Isabella', last_name: 'Rossi', email: 'isabella.rossi@solacehotels.com', phone: '+1 (512) 555-0166', title: 'Guest Experience Lead', company_id: 'cmp_solace', owner_id: 'usr_maya', status: 'lead', source: 'Event', notes: 'Met at Hospitality Tech Expo. Interested in guest Wi-Fi analytics.', created_at: monthDate(1, 22) },
      { id: 'ct_liam', first_name: 'Liam', last_name: "O'Connor", email: 'liam.oconnor@vervefitness.io', phone: '+1 (305) 555-0114', title: 'Founder & CEO', company_id: 'cmp_verve', owner_id: 'usr_priya', status: 'qualified', source: 'Inbound', notes: 'Fast-moving founder. Wants scheduling live before the next franchise cohort.', created_at: monthDate(2, 8) },
      { id: 'ct_chloe', first_name: 'Chloe', last_name: 'Dubois', email: 'chloe.dubois@vervefitness.io', phone: '+1 (305) 555-0182', title: 'Head of Marketing', company_id: 'cmp_verve', owner_id: 'usr_priya', status: 'lead', source: 'Social', notes: 'Reached out after seeing our member retention campaign teardown.', created_at: monthDate(0, 9) },
      { id: 'ct_samuel', first_name: 'Samuel', last_name: 'Adeyemi', email: 'samuel.adeyemi@copperleaf.energy', phone: '+1 (713) 555-0128', title: 'VP Infrastructure', company_id: 'cmp_copperleaf', owner_id: 'usr_jordan', status: 'customer', source: 'Referral', notes: 'Champion for the data lake initiative. Building the internal business case.', created_at: monthDate(4, 1) },
      { id: 'ct_hannah', first_name: 'Hannah', last_name: 'Park', email: 'hannah.park@copperleaf.energy', phone: '+1 (713) 555-0174', title: 'Procurement Manager', company_id: 'cmp_copperleaf', owner_id: 'usr_jordan', status: 'lead', source: 'Outbound', notes: 'Gathering options for field safety onboarding. Budget still being scoped.', created_at: monthDate(0, 11) },
      { id: 'ct_lucas', first_name: 'Lucas', last_name: 'Meyer', email: 'lucas.meyer@nimbuscloudworks.com', phone: '+1 (408) 555-0111', title: 'CTO', company_id: 'cmp_nimbus', owner_id: 'usr_maya', status: 'customer', source: 'Inbound', notes: 'Technical buyer. Values deep product conversations over slide decks.', created_at: monthDate(3, 14) },
      { id: 'ct_grace', first_name: 'Grace', last_name: 'Liu', email: 'grace.liu@nimbuscloudworks.com', phone: '+1 (408) 555-0196', title: 'VP Product', company_id: 'cmp_nimbus', owner_id: 'usr_maya', status: 'qualified', source: 'Website', notes: 'Leading the SSO and identity evaluation. Asked about SCIM provisioning.', created_at: monthDate(1, 27) },
      { id: 'ct_oliver', first_name: 'Oliver', last_name: 'Grant', email: 'oliver.grant@stonebridgelegal.com', phone: '+1 (617) 555-0155', title: 'Managing Partner', company_id: 'cmp_stonebridge', owner_id: 'usr_jordan', status: 'churned', source: 'Referral', notes: 'Moved document storage in-house. Keep warm for advisory work next year.', created_at: monthDate(7, 1) },
      { id: 'ct_amelia', first_name: 'Amelia', last_name: 'Foster', email: 'amelia.foster@stonebridgelegal.com', phone: '+1 (617) 555-0139', title: 'Operations Manager', company_id: 'cmp_stonebridge', owner_id: 'usr_jordan', status: 'lead', source: 'Event', notes: 'Owns the legal intake automation project. Circulating proposal to partners.', created_at: monthDate(0, 13) },
      { id: 'ct_mateo', first_name: 'Mateo', last_name: 'Alvarez', email: 'mateo.alvarez@orbitmedia.co', phone: '+1 (310) 555-0117', title: 'Marketing Director', company_id: 'cmp_orbit', owner_id: 'usr_priya', status: 'qualified', source: 'Social', notes: 'Interested in a website refresh and conversion optimisation retainer.', created_at: monthDate(2, 21) },
      { id: 'ct_zara', first_name: 'Zara', last_name: 'Hussain', email: 'zara.hussain@orbitmedia.co', phone: '+1 (310) 555-0189', title: 'VP Client Partnerships', company_id: 'cmp_orbit', owner_id: 'usr_priya', status: 'qualified', source: 'Social', notes: 'Shared the brief for the brand studio expansion. Proposal expected next week.', created_at: monthDate(1, 9) },
      { id: 'ct_ruby', first_name: 'Ruby', last_name: 'Bennett', email: 'ruby.bennett@juniperfoods.com', phone: '+1 (503) 555-0143', title: 'Head of People', company_id: 'cmp_juniper', owner_id: 'usr_maya', status: 'customer', source: 'Inbound', notes: 'New stakeholder for the supply chain control tower project.', created_at: monthDate(5, 4) },
      { id: 'ct_theo', first_name: 'Theo', last_name: 'Nakamura', email: 'theo.nakamura@juniperfoods.com', phone: '+1 (503) 555-0161', title: 'Supply Chain Lead', company_id: 'cmp_juniper', owner_id: 'usr_maya', status: 'lead', source: 'Outbound', notes: 'Interested in demand forecasting. Follow up after quarter-end close.', created_at: monthDate(1, 12) },
    ];
    for (const contact of contacts) {
      insert(db, 'contacts', { ...contact, updated_at: contact.created_at as string });
    }

    // ---- Deals -------------------------------------------------------------
    const closedDeal = (
      id: string,
      title: string,
      value: number,
      stage: 'won' | 'lost',
      monthsAgo: number,
      day: number,
      company_id: string,
      contact_id: string,
      owner_id: string,
      source: string,
      notes: string,
      lostReason = '',
    ): Row => {
      const closed_at = monthDate(monthsAgo, day, 16);
      return {
        id,
        title,
        value,
        stage,
        probability: stage === 'won' ? 100 : 0,
        expected_close_date: closed_at.slice(0, 10),
        closed_at,
        lost_reason: lostReason,
        source,
        notes,
        company_id,
        contact_id,
        owner_id,
        created_at: monthDate(monthsAgo + 2, Math.min(day + 3, 24), 10),
        updated_at: closed_at,
      };
    };

    const openDeal = (
      id: string,
      title: string,
      value: number,
      stage: 'new' | 'qualified' | 'proposal' | 'negotiation',
      probability: number,
      daysToClose: number,
      company_id: string,
      contact_id: string,
      owner_id: string,
      source: string,
      notes: string,
      ageDays: number,
    ): Row => ({
      id,
      title,
      value,
      stage,
      probability,
      expected_close_date: futureDate(daysToClose),
      closed_at: null,
      lost_reason: '',
      source,
      notes,
      company_id,
      contact_id,
      owner_id,
      created_at: daysAgo(ageDays),
      updated_at: daysAgo(Math.max(0, ageDays - 7)),
    });

    const deals: Row[] = [
      // Closed won — current month
      closedDeal('dl_halcyon_support', 'Customer support hub', 46_000, 'won', 0, 4, 'cmp_halcyon', 'ct_elena', 'usr_maya', 'Referral', 'Expanded support hub to all 14 clinics. Upsell path: analytics add-on.', ),
      closedDeal('dl_atlas_warehouse', 'Warehouse automation rollout', 38_000, 'won', 0, 9, 'cmp_atlas', 'ct_james', 'usr_jordan', 'Outbound', 'Rollout across two plants. Strong reference potential.'),
      // Closed won — previous months
      closedDeal('dl_juniper_billing', 'Self-service billing portal', 45_000, 'won', 1, 22, 'cmp_juniper', 'ct_ruby', 'usr_maya', 'Inbound', 'Finance team loves the reduced invoice queries.'),
      closedDeal('dl_brightline_enablement', 'Sales enablement platform', 33_000, 'won', 1, 14, 'cmp_brightline', 'ct_priya_shah', 'usr_jordan', 'Outbound', 'Initial rollout to 60 account managers.'),
      closedDeal('dl_verve_app', 'Member app relaunch', 33_000, 'won', 2, 20, 'cmp_verve', 'ct_liam', 'usr_priya', 'Inbound', 'Launch tied to spring membership campaign.'),
      closedDeal('dl_stonebridge_vault', 'Legal document vault', 26_000, 'won', 2, 11, 'cmp_stonebridge', 'ct_oliver', 'usr_jordan', 'Referral', 'Partner team adopted the vault for active matters.'),
      closedDeal('dl_nimbus_cloud', 'Cloud cost optimisation', 64_000, 'won', 3, 24, 'cmp_nimbus', 'ct_lucas', 'usr_maya', 'Inbound', 'Finance and engineering both sponsored the project.'),
      closedDeal('dl_solace_messaging', 'Guest messaging suite', 31_500, 'won', 3, 12, 'cmp_solace', 'ct_noah', 'usr_maya', 'Referral', 'Deployed across all 22 boutique properties.'),
      closedDeal('dl_copperleaf_erp', 'ERP integration layer', 78_000, 'won', 4, 21, 'cmp_copperleaf', 'ct_samuel', 'usr_jordan', 'Referral', 'Phase one integrated four core systems.'),
      closedDeal('dl_northwind_ops', 'Store operations hub', 57_000, 'won', 4, 9, 'cmp_northwind', 'ct_ethan', 'usr_priya', 'Inbound', 'Rolled out to 180 stores in under eight weeks.'),
      closedDeal('dl_halcyon_telehealth', 'Telehealth intake suite', 49_000, 'won', 5, 19, 'cmp_halcyon', 'ct_elena', 'usr_maya', 'Referral', 'Reduced patient intake time by 38%.'),
      closedDeal('dl_orbit_brand', 'Brand intelligence dashboard', 28_000, 'won', 5, 8, 'cmp_orbit', 'ct_mateo', 'usr_priya', 'Social', 'Used by the strategy team across three studios.'),
      closedDeal('dl_brightline_tracking', 'Freight tracking portal', 46_000, 'won', 6, 23, 'cmp_brightline', 'ct_priya_shah', 'usr_jordan', 'Outbound', 'Customer-facing tracking rolled out to top 50 shippers.'),
      closedDeal('dl_atlas_quality', 'Production quality suite', 39_000, 'won', 6, 10, 'cmp_atlas', 'ct_james', 'usr_jordan', 'Outbound', 'Cut rework tickets by 22% in the first quarter.'),
      closedDeal('dl_meridian_wealth', 'Wealth advisor workspace', 92_000, 'won', 7, 17, 'cmp_meridian', 'ct_camille', 'usr_maya', 'Referral', 'Flagship win. Opened the door to treasury services.'),
      closedDeal('dl_juniper_forecast', 'Supply chain forecasting', 44_000, 'won', 7, 6, 'cmp_juniper', 'ct_ruby', 'usr_maya', 'Inbound', 'Pilot converted to a company-wide rollout.'),

      // Closed lost
      closedDeal('dl_stonebridge_migration', 'Legacy migration assessment', 21_000, 'lost', 1, 26, 'cmp_stonebridge', 'ct_oliver', 'usr_jordan', 'Referral', 'Decided to keep migration work in-house.', 'Chose in-house build'),
      closedDeal('dl_verve_franchise', 'Franchise onboarding portal', 29_000, 'lost', 2, 16, 'cmp_verve', 'ct_liam', 'usr_priya', 'Inbound', 'Franchise expansion budget delayed to next fiscal year.', 'Budget frozen'),
      closedDeal('dl_copperleaf_trading', 'Energy trading workspace', 67_000, 'lost', 0, 3, 'cmp_copperleaf', 'ct_hannah', 'usr_jordan', 'Outbound', 'Lost in the final round to an incumbent vendor.', 'Competitor selected'),
      closedDeal('dl_orbit_media', 'Retail media network', 35_000, 'lost', 3, 8, 'cmp_orbit', 'ct_zara', 'usr_priya', 'Social', 'No approved budget for the network launch this year.', 'Budget frozen'),
      closedDeal('dl_nimbus_partner', 'Partner portal redesign', 38_000, 'lost', 1, 7, 'cmp_nimbus', 'ct_grace', 'usr_maya', 'Website', 'Nimbus paused partner initiatives until after their rebrand.', 'Timing — revisit next quarter'),
      closedDeal('dl_brightline_route', 'Route optimisation pilot', 27_000, 'lost', 5, 15, 'cmp_brightline', 'ct_daniel', 'usr_jordan', 'Event', 'Chose a specialised routing vendor with deeper telematics coverage.', 'Competitor selected'),
      closedDeal('dl_solace_kiosks', 'Contactless check-in kiosks', 19_500, 'lost', 4, 24, 'cmp_solace', 'ct_noah', 'usr_maya', 'Referral', 'Project stalled while ownership reviews capex.', 'No decision'),

      // Open — New
      openDeal('dl_orbit_rebrand', 'Website redesign & CRO retainer', 18_000, 'new', 10, 24, 'cmp_orbit', 'ct_mateo', 'usr_priya', 'Inbound', 'Kickoff call booked. Need scope for three studio sites.', 5),
      openDeal('dl_solace_wifi', 'Guest Wi-Fi & analytics rollout', 24_000, 'new', 10, 30, 'cmp_solace', 'ct_isabella', 'usr_maya', 'Event', 'Met Isabella at Hospitality Tech Expo. Send capability deck.', 8),
      openDeal('dl_copperleaf_safety', 'Field safety onboarding', 32_000, 'new', 15, 35, 'cmp_copperleaf', 'ct_hannah', 'usr_jordan', 'Outbound', 'Hannah is scoping options. Budget approval expected next quarter.', 12),
      openDeal('dl_northwind_pilot', 'Retail analytics pilot', 16_500, 'new', 15, 21, 'cmp_northwind', 'ct_sofia', 'usr_priya', 'Website', 'Inbound request for a 10-store analytics pilot.', 4),

      // Open — Qualified
      openDeal('dl_halcyon_patient', 'Patient experience platform', 58_000, 'qualified', 35, 48, 'cmp_halcyon', 'ct_marcus', 'usr_maya', 'Referral', 'Marcus is running the technical review. Security docs requested.', 34),
      openDeal('dl_meridian_cloud', 'Enterprise cloud migration', 120_000, 'qualified', 35, 60, 'cmp_meridian', 'ct_camille', 'usr_maya', 'Referral', 'Large transformation scope. Discovery workshops underway.', 41),
      openDeal('dl_verve_scheduling', 'Workforce scheduling suite', 36_000, 'qualified', 35, 40, 'cmp_verve', 'ct_liam', 'usr_priya', 'Inbound', 'Liam wants scheduling live before the next franchise cohort.', 27),
      openDeal('dl_atlas_claims', 'Claims workflow automation', 42_000, 'qualified', 30, 45, 'cmp_atlas', 'ct_aisha', 'usr_jordan', 'Website', 'Security questionnaire in progress with Aisha.', 22),

      // Open — Proposal
      openDeal('dl_brightline_fleet', 'Fleet intelligence dashboard', 72_000, 'proposal', 60, 28, 'cmp_brightline', 'ct_daniel', 'usr_jordan', 'Event', 'Daniel requested volume tiers for 450 vehicles. Proposal with revised pricing sent.', 38),
      openDeal('dl_nimbus_sso', 'Customer identity & SSO', 48_000, 'proposal', 60, 25, 'cmp_nimbus', 'ct_grace', 'usr_maya', 'Website', 'Demo completed. Need to answer SCIM provisioning questions.', 31),
      openDeal('dl_stonebridge_intake', 'Legal intake automation', 28_500, 'proposal', 55, 32, 'cmp_stonebridge', 'ct_amelia', 'usr_jordan', 'Event', 'Proposal with partners. Amelia is championing internally.', 26),
      openDeal('dl_orbit_studio', 'Orbit brand studio expansion', 34_000, 'proposal', 60, 30, 'cmp_orbit', 'ct_zara', 'usr_priya', 'Social', 'Zara shared the creative brief. Proposal expected next week.', 19),

      // Open — Negotiation
      openDeal('dl_meridian_treasury', 'Treasury services portal', 86_000, 'negotiation', 80, 18, 'cmp_meridian', 'ct_camille', 'usr_maya', 'Referral', 'Finalising security review and commercial terms with Camille.', 52),
      openDeal('dl_copperleaf_grid', 'Smart grid data lake', 110_000, 'negotiation', 75, 22, 'cmp_copperleaf', 'ct_samuel', 'usr_jordan', 'Referral', 'Samuel needs ROI figures for the investment committee by Friday.', 46),
      openDeal('dl_solace_loyalty', 'Guest loyalty program', 44_000, 'negotiation', 80, 14, 'cmp_solace', 'ct_noah', 'usr_maya', 'Referral', 'Procurement wants a three-year view. Align on payment terms.', 37),
      openDeal('dl_juniper_control', 'Supply chain control tower', 52_000, 'negotiation', 75, 20, 'cmp_juniper', 'ct_ruby', 'usr_maya', 'Inbound', 'Final scope review with Ruby and the supply chain team.', 33),
    ];
    for (const deal of deals) insert(db, 'deals', deal);

    // ---- Tasks -------------------------------------------------------------
    const tasks: Row[] = [
      { id: 'tsk_01', title: 'Send revised proposal to Camille Laurent', notes: 'Include the three-year payment schedule and security addendum.', due_date: future(4 * 3_600_000), priority: 'high', status: 'open', contact_id: 'ct_camille', deal_id: 'dl_meridian_treasury', assignee_id: 'usr_maya', created_at: daysAgo(1), completed_at: null },
      { id: 'tsk_02', title: 'Follow up with Marcus Bell on security review', notes: 'Share SOC 2 report and data residency overview.', due_date: future(7 * 3_600_000), priority: 'medium', status: 'open', contact_id: 'ct_marcus', deal_id: 'dl_halcyon_patient', assignee_id: 'usr_maya', created_at: daysAgo(1), completed_at: null },
      { id: 'tsk_03', title: 'Call Daniel Okafor about fleet pricing', notes: 'Walk through volume tiers for 450 vehicles.', due_date: future(1 * DAY + 2 * 3_600_000), priority: 'high', status: 'open', contact_id: 'ct_daniel', deal_id: 'dl_brightline_fleet', assignee_id: 'usr_jordan', created_at: daysAgo(2), completed_at: null },
      { id: 'tsk_04', title: 'Share contract redlines with Copperleaf', notes: 'Legal has approved the liability cap. Send updated redlines to Samuel.', due_date: future(-1 * DAY), priority: 'high', status: 'open', contact_id: 'ct_samuel', deal_id: 'dl_copperleaf_grid', assignee_id: 'usr_jordan', created_at: daysAgo(4), completed_at: null },
      { id: 'tsk_05', title: 'Prep QBR deck for Halcyon Health', notes: 'Adoption metrics, expansion roadmap, and patient intake results.', due_date: future(2 * DAY + 1 * 3_600_000), priority: 'medium', status: 'open', contact_id: 'ct_elena', deal_id: null, assignee_id: 'usr_maya', created_at: daysAgo(3), completed_at: null },
      { id: 'tsk_06', title: 'Confirm attendee list for Verve demo', notes: 'Liam, Chloe, and the studio operations lead should attend.', due_date: future(3 * DAY), priority: 'medium', status: 'open', contact_id: 'ct_liam', deal_id: 'dl_verve_scheduling', assignee_id: 'usr_priya', created_at: daysAgo(1), completed_at: null },
      { id: 'tsk_07', title: 'Review Q4 close dates with team', notes: 'Flag any deals slipping past quarter-end in the pipeline review.', due_date: future(4 * DAY), priority: 'low', status: 'open', contact_id: null, deal_id: null, assignee_id: 'usr_maya', created_at: daysAgo(2), completed_at: null },
      { id: 'tsk_08', title: 'Research Orbit Media stakeholders', notes: 'Map the studio leadership team ahead of the rebrand proposal.', due_date: future(5 * DAY), priority: 'low', status: 'open', contact_id: 'ct_mateo', deal_id: 'dl_orbit_rebrand', assignee_id: 'usr_priya', created_at: daysAgo(1), completed_at: null },
      { id: 'tsk_09', title: 'Send welcome pack to Juniper Foods', notes: 'Onboarding guide, implementation checklist, and kickoff recording.', due_date: future(-1 * DAY - 3 * 3_600_000), priority: 'medium', status: 'done', contact_id: 'ct_ruby', deal_id: 'dl_juniper_billing', assignee_id: 'usr_maya', created_at: daysAgo(5), completed_at: hoursAgo(22) },
      { id: 'tsk_10', title: 'Log notes from Meridian discovery', notes: 'Add discovery summary and security requirements to the deal record.', due_date: future(-2 * DAY - 2 * 3_600_000), priority: 'low', status: 'done', contact_id: 'ct_camille', deal_id: 'dl_meridian_cloud', assignee_id: 'usr_jordan', created_at: daysAgo(6), completed_at: hoursAgo(45) },
      { id: 'tsk_11', title: 'Qualify inbound lead from Verve Fitness', notes: 'Completed discovery call and confirmed budget range.', due_date: future(-3 * DAY), priority: 'medium', status: 'done', contact_id: 'ct_liam', deal_id: null, assignee_id: 'usr_priya', created_at: daysAgo(7), completed_at: hoursAgo(69) },
      { id: 'tsk_12', title: 'Draft renewal plan for Stonebridge Legal', notes: 'Explore advisory and intake automation options for next year.', due_date: future(6 * DAY), priority: 'low', status: 'open', contact_id: 'ct_oliver', deal_id: null, assignee_id: 'usr_jordan', created_at: daysAgo(2), completed_at: null },
    ];
    for (const task of tasks) insert(db, 'tasks', task);

    // ---- Activities --------------------------------------------------------
    const activities: Row[] = [
      { id: 'act_01', type: 'call', subject: 'Discovery call with Camille Laurent', notes: 'Walked through the treasury services portal requirements. Camille confirmed security review is the next gate.', contact_id: 'ct_camille', company_id: 'cmp_meridian', deal_id: 'dl_meridian_treasury', user_id: 'usr_maya', occurred_at: hoursAgo(2) },
      { id: 'act_02', type: 'email', subject: 'Sent treasury portal proposal', notes: 'Shared the proposal and implementation timeline with Camille. Follow-up scheduled for Thursday.', contact_id: 'ct_camille', company_id: 'cmp_meridian', deal_id: 'dl_meridian_treasury', user_id: 'usr_maya', occurred_at: hoursAgo(5) },
      { id: 'act_03', type: 'call', subject: 'Creative brief: Orbit brand studio', notes: 'Zara shared the brief for a studio expansion. Proposal expected next week.', contact_id: 'ct_zara', company_id: 'cmp_orbit', deal_id: 'dl_orbit_studio', user_id: 'usr_priya', occurred_at: hoursAgo(8) },
      { id: 'act_04', type: 'meeting', subject: 'QBR with Halcyon Health', notes: 'Reviewed adoption metrics and mapped expansion opportunities for the patient experience platform.', contact_id: 'ct_elena', company_id: 'cmp_halcyon', deal_id: 'dl_halcyon_support', user_id: 'usr_maya', occurred_at: hoursAgo(26) },
      { id: 'act_05', type: 'note', subject: 'Security review notes', notes: 'Marcus needs the SOC 2 report and data residency details before the proposal goes to committee.', contact_id: 'ct_marcus', company_id: 'cmp_halcyon', deal_id: 'dl_halcyon_patient', user_id: 'usr_maya', occurred_at: hoursAgo(29) },
      { id: 'act_06', type: 'call', subject: 'Pricing discussion with Daniel Okafor', notes: 'Daniel wants volume tiers for 450 vehicles. Send updated pricing model.', contact_id: 'ct_daniel', company_id: 'cmp_brightline', deal_id: 'dl_brightline_fleet', user_id: 'usr_jordan', occurred_at: hoursAgo(31) },
      { id: 'act_07', type: 'email', subject: 'Follow-up: fleet dashboard scope', notes: 'Confirmed the pilot would start with two depots and expand after 90 days.', contact_id: 'ct_daniel', company_id: 'cmp_brightline', deal_id: 'dl_brightline_fleet', user_id: 'usr_jordan', occurred_at: hoursAgo(34) },
      { id: 'act_08', type: 'meeting', subject: 'Smart grid data lake workshop', notes: 'Architecture team joined. Agreed on a phased rollout: ingestion first, then forecasting.', contact_id: 'ct_samuel', company_id: 'cmp_copperleaf', deal_id: 'dl_copperleaf_grid', user_id: 'usr_jordan', occurred_at: hoursAgo(50) },
      { id: 'act_09', type: 'note', subject: 'Champion identified at Copperleaf', notes: 'Samuel is building the internal business case and needs ROI figures by Friday.', contact_id: 'ct_samuel', company_id: 'cmp_copperleaf', deal_id: 'dl_copperleaf_grid', user_id: 'usr_jordan', occurred_at: hoursAgo(52) },
      { id: 'act_10', type: 'call', subject: 'Intro call with Hannah Park', notes: 'Hannah is gathering options for field safety onboarding. Early stage, budget TBC.', contact_id: 'ct_hannah', company_id: 'cmp_copperleaf', deal_id: 'dl_copperleaf_safety', user_id: 'usr_jordan', occurred_at: hoursAgo(73) },
      { id: 'act_11', type: 'email', subject: 'Onboarding kickoff recap', notes: 'Sent recap and owners for the Juniper Foods rollout. Kickoff went well.', contact_id: 'ct_ruby', company_id: 'cmp_juniper', deal_id: 'dl_juniper_billing', user_id: 'usr_maya', occurred_at: hoursAgo(77) },
      { id: 'act_12', type: 'meeting', subject: 'Guest loyalty program review', notes: 'Noah loved the tiered rewards concept. Procurement wants a three-year view.', contact_id: 'ct_noah', company_id: 'cmp_solace', deal_id: 'dl_solace_loyalty', user_id: 'usr_maya', occurred_at: hoursAgo(98) },
      { id: 'act_13', type: 'call', subject: 'Negotiation prep with procurement', notes: 'Aligned on payment terms and rollout milestones ahead of final review.', contact_id: 'ct_noah', company_id: 'cmp_solace', deal_id: 'dl_solace_loyalty', user_id: 'usr_maya', occurred_at: hoursAgo(121) },
      { id: 'act_14', type: 'email', subject: 'Proposal sent: Legal intake automation', notes: 'Amelia received the proposal and will circulate it to partners this week.', contact_id: 'ct_amelia', company_id: 'cmp_stonebridge', deal_id: 'dl_stonebridge_intake', user_id: 'usr_jordan', occurred_at: hoursAgo(145) },
      { id: 'act_15', type: 'note', subject: 'Competitor mentioned on treasury deal', notes: 'Meridian is also reviewing a legacy vendor. Our integration story is the differentiator.', contact_id: 'ct_camille', company_id: 'cmp_meridian', deal_id: 'dl_meridian_treasury', user_id: 'usr_maya', occurred_at: hoursAgo(169) },
      { id: 'act_16', type: 'meeting', subject: 'Product demo with Nimbus Cloudworks', notes: "Grace's team tested SSO flows. Follow up with answers on SCIM provisioning.", contact_id: 'ct_grace', company_id: 'cmp_nimbus', deal_id: 'dl_nimbus_sso', user_id: 'usr_maya', occurred_at: hoursAgo(192) },
      { id: 'act_17', type: 'call', subject: 'Check-in with Liam on timeline', notes: 'Verve wants scheduling live before the next franchise cohort in Q1.', contact_id: 'ct_liam', company_id: 'cmp_verve', deal_id: 'dl_verve_scheduling', user_id: 'usr_priya', occurred_at: hoursAgo(215) },
      { id: 'act_18', type: 'email', subject: 'Sent onboarding welcome pack', notes: "Ethan's team received the welcome pack and implementation checklist.", contact_id: 'ct_ethan', company_id: 'cmp_northwind', deal_id: 'dl_northwind_ops', user_id: 'usr_priya', occurred_at: hoursAgo(242) },
      { id: 'act_19', type: 'note', subject: 'Renewal risk at Stonebridge Legal', notes: 'Oliver is moving document storage in-house. Keep the relationship warm for advisory work.', contact_id: 'ct_oliver', company_id: 'cmp_stonebridge', deal_id: null, user_id: 'usr_jordan', occurred_at: hoursAgo(300) },
    ];
    for (const activity of activities) {
      insert(db, 'activities', { ...activity, created_at: activity.occurred_at });
    }

    db.exec('COMMIT');
    return true;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function seedIfEmpty(db: DatabaseSync): boolean {
  return seedDatabase(db, { force: false });
}
