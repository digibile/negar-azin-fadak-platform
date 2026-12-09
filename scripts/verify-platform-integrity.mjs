import fs from "node:fs";
import path from "node:path";

const root=process.cwd();
const migration=fs.readFileSync(path.join(root,"database/migrations/005_module_registry.sql"),"utf8");
const storage=fs.readFileSync(path.join(root,"database/migrations/008_all_45_module_storage.sql"),"utf8");
const runtime=fs.readFileSync(path.join(root,"database/migrations/009_activate_45_module_runtime.sql"),"utf8");
const server=fs.readFileSync(path.join(root,"apps/api/src/server.ts"),"utf8");
const tenantContent=fs.readFileSync(path.join(root,"apps/api/src/tenant-content.ts"),"utf8");
const command=fs.readFileSync(path.join(root,"apps/api/src/domain-command-platform.ts"),"utf8");
const stage1927=fs.readFileSync(path.join(root,"database/migrations/012_stage_19_27_operational.sql"),"utf8");
const commerce=fs.readFileSync(path.join(root,"apps/api/src/domain-commerce.ts"),"utf8");
const communication=fs.readFileSync(path.join(root,"apps/api/src/domain-communication.ts"),"utf8");
const operationsPage=fs.readFileSync(path.join(root,"apps/web/app/operations/page.tsx"),"utf8");
const stage2835=fs.readFileSync(path.join(root,"database/migrations/013_stage_28_35_operational.sql"),"utf8");
const stage3645=fs.readFileSync(path.join(root,"database/migrations/014_stage_36_45_operational.sql"),"utf8");
const organization=fs.readFileSync(path.join(root,"apps/api/src/domain-organization.ts"),"utf8");
const commandPage=fs.readFileSync(path.join(root,"apps/web/app/command-center/page.tsx"),"utf8");
const sidebar=fs.readFileSync(path.join(root,"apps/web/app/admin/AdminSidebar.tsx"),"utf8");
const modulePage=fs.readFileSync(path.join(root,"apps/web/app/modules/page.tsx"),"utf8");
const logistics=fs.readFileSync(path.join(root,"apps/api/src/logistics.ts"),"utf8");


if(!server.includes('app.use("/api/content",tenantContentRouter)'))throw new Error("Tenant-scoped content router is not mounted");
for(const route of ['router.get("/forms"','router.post("/forms"','router.put("/forms/:id"','router.get("/pages"','router.post("/pages"','router.put("/pages/:id"']){
 if(!tenantContent.includes(route))throw new Error("Tenant-scoped content route is missing: "+route);
}
if((tenantContent.match(/where tenant_id=\$1/g)||[]).length!==2||(tenantContent.match(/and tenant_id=\$6/g)||[]).length!==2||(tenantContent.match(/insert into (form_definitions|page_definitions)\(tenant_id,/g)||[]).length!==2)throw new Error("Tenant-scoped content read, create, and update predicates are incomplete");
if(/app\.(get|post|put|patch|delete)\("\/api\/content\/(forms|pages)(\/|")/.test(server))throw new Error("Unscoped legacy content route is registered before tenant-scoped router");
if(server.includes("formSchema")||server.includes("pageSchema"))throw new Error("Legacy content validation imports remain in the root server");

const expected=[
"governance","identity","master-data","customer-360","smart-calendar","business-rules","sla",
"accounting-finance","treasury-bank","wallet-ledger","credit-facilities","credit-scoring","loans-contracts","installments","collections",
"sales-trade","marketplace","delivery-logistics","commission","settlement","payments","providers-integrations",
"communications","events-notifications","crm","contact-center","tickets-support",
"documents-office","digital-binder","web-domain","page-builder","form-builder","content-management","negar-ai",
"human-resources","projects-operations","reports-analytics",
"command-center","monitoring-events","audit-control","documentation","api-integration","infrastructure-data","mobile-app","quality-lifecycle"
];

const missing=expected.filter(x=>!migration.includes("'"+x+"'")&&!migration.includes('"'+x+'"'));
if(missing.length)throw new Error("Module registry missing: "+missing.join(", "));
for(const table of ["command_actions","monitoring_events","audit_events","documents","api_clients","data_sources","mobile_devices","quality_checks"]){
 if(!storage.includes("create table if not exists "+table))throw new Error("Storage table missing: "+table);
}
if(!runtime.includes("update module_runtime")||!runtime.includes("lifecycle='active'"))throw new Error("Runtime activation statement missing");
for(const code of ["command-center","monitoring-events","audit-control","documentation","api-integration","infrastructure-data","mobile-app","quality-lifecycle"]){
 if(!command.includes('"'+code+'"'))throw new Error("Command router missing: "+code);
}
if(!server.includes('domainCommandPlatformRouter'))throw new Error("Command router is not mounted");
for(const code of ["commission","settlement","payments","providers-integrations","communications","events-notifications","crm","contact-center","tickets-support"]){
 if(!migration.includes("'"+code+"'"))throw new Error("Stage 19-27 registry missing: "+code);
}
if(!stage1927.includes("idx_commission_rules_rate")||!stage1927.includes("idx_payments_method_updated"))throw new Error("Stage 19-27 operational migration incomplete");
if(!commerce.includes("pagination")||!communication.includes("pagination"))throw new Error("Stage 19-27 API pagination missing");
if(!stage2835.includes("idx_employees_department_updated")||!stage2835.includes("idx_projects_status_updated"))throw new Error("Stage 28-35 operational migration incomplete");
if(!organization.includes("pagination"))throw new Error("Stage 36-37 API pagination missing");
if(!command.includes("pagination"))throw new Error("Stage 38-45 API pagination missing");
for(const marker of ["idx_command_actions_type_updated","idx_monitoring_events_severity_time","idx_audit_events_entity_time","idx_api_clients_updated","idx_data_sources_type_updated","idx_mobile_devices_platform_updated","idx_quality_checks_score"])if(!stage3645.includes(marker))throw new Error("Stage 36-45 operational migration incomplete: "+marker);
if(!commandPage.includes("/api/domain/monitoring-events")||!commandPage.includes("/api/domain/command-center"))throw new Error("Stage 38-45 command center missing");
if(!operationsPage.includes('const target=[')||!operationsPage.includes('مرکز عملیات ۱۹ تا ۲۷'))throw new Error("Stage 19-27 operations page missing");
const forbidden=new RegExp("(^|[^A-Za-z])"+String.fromCharCode(69,82,80)+"([^A-Za-z]|$)","i");
for(const file of [migration,storage,runtime,stage1927,stage2835,stage3645,server,command,commerce,communication,organization,operationsPage,commandPage,sidebar])if(forbidden.test(file))throw new Error("Forbidden terminology detected");
const panelNavigationMigration=fs.readFileSync(path.join(root,"database/migrations/168_canonical_panel_navigation_items.sql"),"utf8");
const panelNavigationEnhancement=fs.readFileSync(path.join(root,"database/migrations/169_complete_central_panel_navigation_tabs.sql"),"utf8");
const panelFinancialNavigationRoutes=fs.readFileSync(path.join(root,"database/migrations/172_financial_panel_navigation_routes.sql"),"utf8");
const panelReconciliationRoute=fs.readFileSync(path.join(root,"database/migrations/173_route_reconciliation_panel_to_accounting_workspace.sql"),"utf8");
const panelRolePermissions=fs.readFileSync(path.join(root,"database/migrations/170_complete_canonical_menu_role_permissions.sql"),"utf8");
const panelLegacyMenuCleanup=fs.readFileSync(path.join(root,"database/migrations/171_hide_legacy_admin_menu_children.sql"),"utf8");
const panelFinanceRoutes=fs.readFileSync(path.join(root,"database/migrations/172_financial_panel_navigation_routes.sql"),"utf8");
const panelNavigationTest=fs.readFileSync(path.join(root,"apps/api/src/operational-menu-integrity.test.ts"),"utf8");
const adminDashboard=fs.readFileSync(path.join(root,"apps/web/app/admin/page.tsx"),"utf8");
const dynamicMenu=fs.readFileSync(path.join(root,"apps/api/src/dynamic-menu.ts"),"utf8");
const adminLayout=fs.readFileSync(path.join(root,"apps/web/app/admin/layout.tsx"),"utf8");
const canonicalPanelKeys=["01-dashboard","02-organizations","03-users-access","04-customers-360","05-smart-calendar","06-business-rules","07-sla","08-accounting-finance","09-commerce-stores","10-domains","11-merchants","12-sellers","13-payments-settlement","14-form-builder","15-menu-builder","16-page-builder","17-frontend-management","18-notifications","19-documents-governance","20-system-settings"];
const panelSeedEntries=[...panelNavigationMigration.matchAll(/\('([^']+)','([^']+)','([^']+)','([^']+)',(\d+),'([^']+)'\)/g),...panelNavigationEnhancement.matchAll(/\('([^']+)','([^']+)','([^']+)','([^']+)',(\d+),'([^']+)'\)/g)];
if(panelSeedEntries.length!==148)throw new Error("Database navigation migrations must persist all 148 canonical child entries; found "+panelSeedEntries.length);
const panelChildKeys=new Set(),panelChildCounts=new Map();
for(const entry of panelSeedEntries){
 const [,key,parent,title,route,sortOrder,permission]=entry;
 if(panelChildKeys.has(key))throw new Error("Duplicate persisted panel child key: "+key);
 panelChildKeys.add(key);
 if(!canonicalPanelKeys.includes(parent))throw new Error("Panel child has an unknown canonical parent: "+parent);
 if(!title.trim()||!route.startsWith("/")||!permission)throw new Error("Panel child title, internal route, or permission is missing: "+key);
 panelChildCounts.set(parent,(panelChildCounts.get(parent)||0)+1);
}
for(const key of canonicalPanelKeys)if(!panelChildCounts.get(key))throw new Error("Canonical panel has no persisted database navigation children: "+key);
if(!panelNavigationMigration.includes("select id,'admin',true,sort_order,false"))throw new Error("Operational module placeholders must be hidden from the admin menu after their functional links are persisted");
if(!panelNavigationEnhancement.includes("smart-calendar-5")||!panelNavigationEnhancement.includes("business-rules-5")||!panelNavigationEnhancement.includes("sla-4"))throw new Error("Calendar, business-rule and SLA menu entries must target distinct implemented tabs");
for(const permission of ["modules:domain-management:read","modules:acceptors:read","modules:sellers:read","modules:payments-settlement:read","modules:page-builder:read","modules:frontend-management:read","modules:communications:read","modules:documents-governance:read"])if(!panelRolePermissions.includes(permission))throw new Error("Canonical submenu role permission migration is missing: "+permission);
if(!panelLegacyMenuCleanup.includes("coalesce(child.menu_key,'') not like 'panel-%'")||!panelLegacyMenuCleanup.includes("is_visible=false"))throw new Error("Legacy child menu records must be hidden after canonical menu migration");
if(!panelFinanceRoutes.includes("panel-08-child-03")||!panelFinanceRoutes.includes("tab=reports")||!panelFinanceRoutes.includes("panel-08-child-19")||!panelFinanceRoutes.includes("tab=centers"))throw new Error("Finance report and management-accounting menu routes must target their dedicated workspace tabs");
if(!panelNavigationTest.includes("148 functional child routes")||!panelNavigationTest.includes("30 operational module records"))throw new Error("Database menu integration test must validate all canonical children and duplicate visibility");
if(!dynamicMenu.includes('router.get("/api/dashboard/menu-tree"')||!dynamicMenu.includes("from menu_items")||!dynamicMenu.includes("CANONICAL_ROOT_KEYS"))throw new Error("Canonical menu API must build the navigation tree from database records");
if(!sidebar.includes('/api/dashboard/menu-tree?panel=admin')||sidebar.includes("MASTER_MENU")||!sidebar.includes("function flattenTitles(nodes:MenuNode[])"))throw new Error("Admin sidebar must render and search the recursive database menu without a local menu definition");
if(!adminDashboard.includes('/api/dashboard/menu-tree?panel=admin')||adminDashboard.includes("MASTER_MENU")||!adminDashboard.includes("canonical-panel-grid"))throw new Error("Management dashboard must render panel cards from the database menu API");
if(!adminLayout.includes('/api/dashboard/menu-tree?panel=admin')||adminLayout.includes("const items=[")||!adminLayout.includes("visit(result.items||[])"))throw new Error("Command palette must use the same database menu tree instead of a parallel hardcoded menu");
if(fs.existsSync(path.join(root,"apps/web/app/admin/master-menu.ts")))throw new Error("The obsolete frontend master-menu definition must be deleted after database migration");
const routeRegistryBlock=modulePage.match(/const MODULE_ROUTE_REGISTRY\s*:\s*Record<string,\s*\(context:\s*ModuleRouteContext\)\s*=>\s*React\.ReactNode>\s*=\s*\{([\s\S]*?)\n\};/);
const operationalCodesBlock=modulePage.match(/const operationalModuleCodes\s*=\s*\[([\s\S]*?)\];/);
const landingCodesBlock=modulePage.match(/const canonicalLandingCodes\s*=\s*\[([\s\S]*?)\];/);
if(!routeRegistryBlock||!operationalCodesBlock||!landingCodesBlock)throw new Error("Unified module route registry could not be parsed");
if(modulePage.includes("WORKSPACE_REGISTRY")||modulePage.includes("CANONICAL_LANDING_CODES")||modulePage.includes("CANONICAL_WORKSPACES")||modulePage.includes("GENERIC_OPERATIONAL_WORKSPACES")||modulePage.includes("const canonicalCodes"))throw new Error("Duplicate module dispatcher registries must be removed");
if(operationalCodesBlock[1].includes("\"48-shipping-delivery\"")||!routeRegistryBlock[1].includes("\"48-shipping-delivery\": () => <LogisticsWorkspace />"))throw new Error("Shipping and delivery must use the existing logistics workspace, not the generic record placeholder");
if(operationalCodesBlock[1].includes("\"49-reconciliation\"")||!routeRegistryBlock[1].includes("\"49-reconciliation\": () => <AccountingFinanceWorkspace />")||!panelReconciliationRoute.includes("/modules/?code=49-reconciliation&tab=reconciliation"))throw new Error("Reconciliation must use the existing accounting reconciliation workspace, not the generic record placeholder");
if(!panelFinancialNavigationRoutes.includes("/modules/?code=08-accounting-finance&tab=reports")||!panelFinancialNavigationRoutes.includes("/modules/?code=08-accounting-finance&tab=centers"))throw new Error("Financial reporting and management accounting must open their dedicated finance workspace tabs");
if(!logistics.includes("modules:48-shipping-delivery:")||!logistics.includes("canLogistics")||!logistics.includes('requireLogisticsPermission("write")'))throw new Error("Shipping API must honor canonical module permissions as well as legacy logistics permissions");
const declaredCodes=new Set([
 ...[...routeRegistryBlock[1].matchAll(/^\s*"([^"]+)"\s*:/gm)].map(match=>match[1]).filter(code=>!code.startsWith("panel:")),
 ...[operationalCodesBlock[1],landingCodesBlock[1]].flatMap(part=>[...part.matchAll(/"([^"]+)"/g)].map(match=>match[1])),
 ...[...modulePage.matchAll(/if\(code===["']([^"']+)["']\)/g)].map(match=>match[1])
]);
for(const entry of panelSeedEntries){
 const route=entry[4];
 const match=route.match(/[?&]code=([^&]+)/);
 if(match){
  const code=decodeURIComponent(match[1]);
  if(!declaredCodes.has(code))throw new Error("Persisted menu route has no registered module destination: "+entry[3]+" -> "+route);
  continue;
 }
 const pathname=route.split("?")[0].replace(/\/$/,"").split("/").filter(Boolean).join("/");
 const routeFile=path.join(root,"apps/web/app",pathname,"page.tsx");
 if(!fs.existsSync(routeFile))throw new Error("Persisted menu route has no page implementation: "+entry[3]+" -> "+route);
}
if(!panelNavigationMigration.includes("'مرکز فرماندهی عملیاتی','/command-center'"))throw new Error("Panel 01 command center route must be persisted in the database menu");
if(!sidebar.includes("normalize(item.child_items||[])")||!sidebar.includes("normalize(menuItems)"))throw new Error("Sidebar must recursively render the API-provided menu tree");

const workflowDir=path.join(root,".github/workflows");
const workflowFiles=fs.readdirSync(workflowDir).filter(name=>/\.ya?ml$/i.test(name));
if(workflowFiles.length!==1||workflowFiles[0]!=="deploy-sookar-main.yml")throw new Error("Deployment workflow must have exactly one canonical entry point; found: "+workflowFiles.join(", "));
const deployWorkflow=fs.readFileSync(path.join(workflowDir,"deploy-sookar-main.yml"),"utf8");
if(/^\s*push\s*:/m.test(deployWorkflow)&&!deployWorkflow.includes("if: ${{ github.event_name == 'push' || github.event_name == 'workflow_dispatch' }}")&&!deployWorkflow.includes("if: ${{ github.event_name == 'push' || github.event_name == 'pull_request' || github.event_name == 'workflow_dispatch' }}"))throw new Error("Main pushes and manual reviewed releases must run the unified build job");
if(!/^on:\s*\n(?:[\s\S]*?\n)?\s+workflow_dispatch:/m.test(deployWorkflow))throw new Error("Unified workflow must expose one explicit manual build/deploy entry point");
if(!dynamicMenu.includes('router.get("/api/dashboard/menu-tree"')||!server.includes("app.use(dynamicMenuRouter)"))throw new Error("Canonical dashboard menu-tree API is missing or not mounted");
if(!deployWorkflow.includes("workflow_dispatch:")||!deployWorkflow.includes("deploy_to_server:")||!deployWorkflow.includes("default: false"))throw new Error("Manual deployment must require an explicit approval input");
if(!deployWorkflow.includes("Verify exact release SHA belongs to main")||!deployWorkflow.includes("git fetch --no-tags --unshallow origin main")||!deployWorkflow.includes("git merge-base --is-ancestor \"$TARGET_SHA\" FETCH_HEAD")||!deployWorkflow.includes("test \"$(git rev-parse HEAD)\" = \"$TARGET_SHA\""))throw new Error("Production deployment must verify the exact requested SHA is already reachable from main using full history");
if(deployWorkflow.includes("Ensure DirectAdmin SSL is enabled"))throw new Error("Automatic SSL enablement must remain disabled to avoid certificate rate-limit loops");
for(const step of ["Prepare SSH","Preflight Sookar.ir production target","Upload release","Deploy with rollback","Production health and release check","Reload DirectAdmin Nginx configuration","Configure DirectAdmin Nginx routes","Verify public HTTPS endpoint"]){
 const gatedStepStart=deployWorkflow.indexOf("- name: "+step);
 const gate=deployWorkflow.slice(gatedStepStart,gatedStepStart+500);
 if(gatedStepStart<0||!gate.includes("if: ${{ github.event_name == 'workflow_dispatch' && inputs.deploy_to_server }}"))throw new Error("Production step must require explicit manual workflow approval: "+step);
}
if(deployWorkflow.includes("github.event.head_commit.message")||deployWorkflow.includes("[deploy-sookar]")||deployWorkflow.includes("[deploy-digibile]"))throw new Error("Commit messages must never trigger production deployment");
if(!deployWorkflow.includes("if: ${{ github.event_name == 'workflow_dispatch' && inputs.deploy_to_digibile }}"))throw new Error("Digibile deployment must require explicit manual workflow approval");
if(!deployWorkflow.includes("Upload reviewable build artifact")||deployWorkflow.indexOf("Package exact SHA")>deployWorkflow.indexOf("Upload reviewable build artifact"))throw new Error("Build artifact must be packaged before review upload");
if(deployWorkflow.includes("if: ${{ github.event_name == 'push' || inputs.deploy_to_server }}"))throw new Error("A normal main push must never bypass explicit production deployment approval");
if(!deployWorkflow.includes("group: ${{ github.event_name == 'workflow_dispatch' && 'sookar-production-direct' || github.ref }}")||!deployWorkflow.includes("cancel-in-progress: false"))throw new Error("Production deployment must be serialized while independent CI refs remain concurrent");
if(!deployWorkflow.includes("--exclude='.env.*'"))throw new Error("Release package must exclude environment files");
if(deployWorkflow.includes("letsencrypt.sh request"))throw new Error("Production deployment must not request SSL certificates automatically; prevent rate-limit loops");
if(!deployWorkflow.includes("-checkend 86400")||!deployWorkflow.includes('-checkhost sookar.ir'))throw new Error("Production deployment must validate the existing sookar.ir SSL certificate expiry and hostname");
if(deployWorkflow.includes("sookar.com")||!deployWorkflow.includes("/home/sookar/domains/sookar.ir/negar-platform")||!deployWorkflow.includes("Preflight Sookar.ir production target"))throw new Error("Deployment must target and preflight only the canonical sookar.ir domain");


const rootPage=fs.readFileSync(path.join(root,"apps/web/app/page.tsx"),"utf8");
const marketplaceRoute=fs.readFileSync(path.join(root,"apps/web/app/marketplace/page.tsx"),"utf8");
const rootLayout=fs.readFileSync(path.join(root,"apps/web/app/layout.tsx"),"utf8");
const sharedMarketplacePage=fs.readFileSync(path.join(root,"apps/web/app/marketplace/MarketplacePage.tsx"),"utf8");
if((!rootPage.includes('from "./sookar-home"')&&!rootPage.includes('from "./marketplace/MarketplacePro"')&&!rootPage.includes('from "./marketplace/MarketplacePage"')&&!rootPage.includes('from "./store/page"')&&!rootPage.includes('from "./digibile-home"'))||(!marketplaceRoute.includes('from "../sookar-home"')&&!marketplaceRoute.includes('from "./MarketplacePro"')&&!marketplaceRoute.includes('from "./MarketplacePage"')))throw new Error("Sookar.ir root and /marketplace must each serve the canonical storefront implementation");
if((rootPage.includes('from "./marketplace/MarketplacePage"')||marketplaceRoute.includes('from "./MarketplacePage"'))&&!/<StorePage\s+variant="marketplace-pro"\s*\/>/.test(sharedMarketplacePage))throw new Error("Shared canonical storefront must render the selected Marketplace Pro store implementation");
if(rootPage.includes('from "./store/page"')&&!rootPage.includes('<StorePage variant="marketplace-pro" />'))throw new Error("Sookar.ir root must use the selected Marketplace UI storefront variant");
if(marketplaceRoute.includes('from "./MarketplacePro"')){const marketplacePro=fs.readFileSync(path.join(root,"apps/web/app/marketplace/MarketplacePro.tsx"),"utf8");if(!marketplacePro.includes('fetch("/api/public/marketplace"')||!marketplacePro.includes("نگار آذین فدک")||!marketplacePro.includes("AddToCartButton"))throw new Error("NAF Marketplace Pro must use the live catalog, NAF identity, and shared cart actions");}
const sookarHome=fs.readFileSync(path.join(root,"apps/web/app/sookar-home.tsx"),"utf8");
if(!sookarHome.includes('fetch("/api/public/marketplace"')||sookarHome.includes('variant="technolife"'))throw new Error("Sookar homepage must use the public marketplace catalog without the legacy Technolife variant");
if(!rootLayout.includes('const siteUrl = "https://sookar.ir"')||!rootLayout.includes('"@type": "OnlineStore"'))throw new Error("Root storefront SEO metadata must use sookar.ir and OnlineStore schema");

const storefront=fs.readFileSync(path.join(root,"apps/web/app/store/page.tsx"),"utf8");
const productDetail=fs.readFileSync(path.join(root,"apps/web/app/store/product/[slug]/page.tsx"),"utf8");
if(!productDetail.includes('|| "https://sookar.ir"')||!productDetail.includes('"x-forwarded-host":publicHost')||productDetail.includes("negarzinfadak.ir")||productDetail.includes("schema.org/InStock"))throw new Error("Product detail must resolve the Sookar catalog host and avoid unverified stock claims");
const publicCatalogApi=fs.readFileSync(path.join(root,"apps/api/src/domain-marketplace.ts"),"utf8");
const categoryMigration=fs.readFileSync(path.join(root,"database/migrations/126_storefront_category_taxonomy.sql"),"utf8");
const productManagement=fs.readFileSync(path.join(root,"apps/web/app/marketplace/products/page.tsx"),"utf8");
const sellerManagement=fs.readFileSync(path.join(root,"apps/web/app/marketplace/sellers/page.tsx"),"utf8");
const storeDirectory=path.join(root,"apps/web/app/marketplace/directory/page.tsx");
if(!publicCatalogApi.includes('domainMarketplaceRouter.get("/api/public/marketplace"')||!publicCatalogApi.includes("p.status='active'")||!publicCatalogApi.includes("sl.status='active'"))throw new Error("Public catalog must expose only published products from active sellers");
if(!categoryMigration.includes("create table if not exists marketplace_categories")||!categoryMigration.includes("unique(tenant_id,code)")||!categoryMigration.includes("where t.status='active'"))throw new Error("Persistent tenant-scoped category taxonomy migration is incomplete");
const storefrontTaxonomy=fs.readFileSync(path.join(root,"database/migrations/136_digikala_reference_storefront_categories.sql"),"utf8");
if(!storefrontTaxonomy.includes("('pet-shop','پت شاپ',180)")||!storefrontTaxonomy.includes("on conflict(tenant_id,code) do update")||!panelNavigationMigration.includes("'/marketplace/categories'"))throw new Error("Persistent Digikala-reference category taxonomy and central-menu route are incomplete");
if(!publicCatalogApi.includes('domainMarketplaceRouter.get("/api/marketplace/categories"')||!publicCatalogApi.includes("from marketplace_categories where tenant_id=$1 and status='active'"))throw new Error("Authenticated category API must read the tenant-scoped taxonomy");
if(!productManagement.includes('api<{items:Category[]}>("/api/marketplace/categories")')||!productManagement.includes("categories.map(item => <option"))throw new Error("Product entry must select categories from the central database taxonomy");

if(!storefront.includes('fetch("/api/public/marketplace"')||!storefront.includes("showAllProducts ? products.length : 20")||!storefront.includes("canonicalCategory(product.category) === selectedCategory")||!storefront.includes("categories.map(([key, name]) => {")||!storefront.includes("BROWSE_CATEGORIES")||!storefront.includes("دسته‌بندی‌های بازارگاه"))throw new Error("Storefront must keep its first-party catalog, internal product routes, canonical category filters, and complete category listing");
const expectedStorefrontCategories=["موبایل","ابزارآلات","لپ تاپ","پزشکی و سلامت","کالای دیجیتال","شهر کتاب و هنر","خانه و آشپزخانه","ورزش و سفر","لوازم خانگی برقی","کارت هدیه","آرایشی بهداشتی","سوپرمارکتی","مد و پوشاک","اسباب‌بازی و کودک","طلا و نقره","بومی و محلی","خودرو و موتور","پت شاپ"];
if(!storefront.includes('role="menu" aria-label="دسته‌بندی کالاها"')||expectedStorefrontCategories.some(name=>!storefront.includes(name)||!storefrontTaxonomy.includes(name)))throw new Error("Storefront category dropdown must expose the approved 18-category navigation in the public UI and persisted taxonomy");
if(storefront.includes("/api/public/digikala-catalog")||storefront.includes("sk-source-catalog"))throw new Error("Public storefront must not expose the authenticated source-catalog management endpoint");
if(storefront.includes("product.source_url")&&(!storefront.includes('"/store/product/" + encodeURIComponent(product.sku || product.id)')||storefront.includes("href={product.source_url}")||!storefront.includes("!product.is_reference && <AddToCartButton")))throw new Error("Public catalog items must use internal product routes and reference-only items must not enter the cart");
if(!publicCatalogApi.includes('domainMarketplaceRouter.post("/api/marketplace/products/import-demo-catalog",requireAuth,requirePermission("product:manage")')||!publicCatalogApi.includes('demoCatalog:true')||!publicCatalogApi.includes('sourceType:"demo-reference-import"')||!publicCatalogApi.includes('SOOKAR-DEMO-')||!publicCatalogApi.includes("importDigikalaImage(source.image_url,mediaDir,tenantId)")||!publicCatalogApi.includes("const ctx=await tenantContext(req,(req as any).user)")||!publicCatalogApi.includes("coalesce(p.attributes->>'demoCatalog','false') <> 'true'"))throw new Error("Sookar demo/reference imports must be tenant-scoped, explicitly marked, locally imaged, and excluded from the live-purchase catalog");
if(!storefront.includes("product.is_demo_product"))throw new Error("Storefront must distinguish demo products programmatically");
const digibileTemplate=fs.readFileSync(path.join(root,"apps/web/public/templates/digibile-marketplace/index.html"),"utf8");
if(digibileTemplate.includes("قیمت منبع")||!digibileTemplate.includes("مشاهده محصول")||!digibileTemplate.includes("dgDetailOverlay")||!digibileTemplate.includes("افزودن به سبد"))throw new Error("Digibile storefront must hide technical source-price labels and provide product details and cart actions");
const productDetailPage=fs.readFileSync(path.join(root,"apps/web/app/store/product/[slug]/page.tsx"),"utf8");
if(!productDetailPage.includes("product.is_demo_product")||!productDetailPage.includes("!product.is_reference")||!productDetailPage.includes("سفارش نهایی و پرداخت واقعی غیرفعال‌اند"))throw new Error("Product detail must keep demo items local and prevent reference-only items from entering the cart");
if(publicCatalogApi.includes('catalogMode:"reference"')&&(!publicCatalogApi.includes("is_reference:true")||!publicCatalogApi.includes("referenceOnly:true")||!publicCatalogApi.includes("کالای قابل فروش دیجی‌بایل محسوب نمی‌شوند")))throw new Error("Public reference catalog must remain explicitly non-purchasable and separate from the owned catalog");
if(!publicCatalogApi.includes('domainMarketplaceRouter.get("/api/marketplace/digikala-catalog",requireAuth,requirePermission("product:manage")')||publicCatalogApi.includes('domainMarketplaceRouter.get("/api/public/digikala-catalog"')||!publicCatalogApi.includes('domainMarketplaceRouter.get("/api/marketplace/digikala-product/:sourceId",requireAuth,requirePermission("product:manage")'))throw new Error("Reference catalog and direct product lookup must be restricted to authenticated product management");
if(!publicCatalogApi.includes('domainMarketplaceRouter.post("/api/marketplace/products/import-reference"')||!publicCatalogApi.includes('sourceType:"reference-import"')||!publicCatalogApi.includes('getDigikalaProductById(sourceId)')||!publicCatalogApi.includes('galleryImages:localGallery')||!publicCatalogApi.includes('"/api/public/media/catalog/"+ctx.id+"/"+filename'))throw new Error("Reference import must create internal drafts and store main and gallery images in first-party media");
const ownedPricingMigration=fs.readFileSync(path.join(root,"database/migrations/137_catalog_pricing_owned_source_only.sql"),"utf8");
if(!ownedPricingMigration.includes("price_policy = 'manual'")||!publicCatalogApi.includes("price_policy='manual'")||publicCatalogApi.includes('entry.price_policy==="mirror"')||publicCatalogApi.includes('entry.price_policy==="markup"')||productManagement.includes('value="mirror"')||productManagement.includes('value="markup"'))throw new Error("Reference sync must never change the platform-owned sale price");
if(!publicCatalogApi.includes('domainMarketplaceRouter.patch("/api/marketplace/products/:id",requireAuth,requirePermission("product:manage")')||!publicCatalogApi.includes("canonicalMarketplaceCategory(product.category),0,product.currency")||!publicCatalogApi.includes("attributes.priceReviewRequired===true")||!productManagement.includes("ویرایش قیمت و مشخصات")||!productManagement.includes("قیمت فروش خودمان"))throw new Error("Imported products must start without a sale price and require internal price review before publishing");
if(!productManagement.includes('api<SourceCatalog>("/api/marketplace/digikala-catalog")')||!productManagement.includes("url.pathname.match")||!productManagement.includes("دسته‌بندی مرجع"))throw new Error("Admin import must support authenticated reference browsing, product links, and category filtering");
if(!publicCatalogApi.includes('domainMarketplaceRouter.post("/api/marketplace/digikala-category",requireAuth,requirePermission("product:manage")')||!publicCatalogApi.includes("getDigikalaCategoryProducts")||!productManagement.includes('"/api/marketplace/digikala-category"')||!productManagement.includes("mp-source-category-url"))throw new Error("Admin must support authenticated category URL import into internal drafts");
const categoryManagement=fs.readFileSync(path.join(root,"apps/web/app/marketplace/categories/page.tsx"),"utf8");
if(!categoryManagement.includes('api<CategoryList>("/api/marketplace/categories")')||!categoryManagement.includes('method:"POST"')||!categoryManagement.includes('method:"PATCH"')||!productManagement.includes("/api/marketplace/digikala-product/")||!productManagement.includes("شناسه یا لینک محصول دیجی‌کالا")||!productManagement.includes('get("tab") === "import"')||!panelNavigationMigration.includes("'/marketplace/products?tab=import'"))throw new Error("Admin category CRUD and direct Digikala product URL lookup must be available from the central menu");
if(!fs.readFileSync(path.join(root,"apps/api/src/server.ts"),"utf8").includes('app.use("/api/public/media"')||!fs.readFileSync(path.join(root,"docker-compose.production.yml"),"utf8").includes("catalog_media:/app/media"))throw new Error("First-party catalog media must be served and persisted");
if(!productManagement.includes('/api/marketplace/products/import-reference')||!productManagement.includes("ورود به کاتالوگ داخلی"))throw new Error("Product workspace must support selected reference import into the internal catalog");
if(!fs.existsSync(path.join(root,"apps/web/app/marketplace/products/products-workspace.css")))throw new Error("Responsive enterprise product workspace styles are missing");
if(!productManagement.includes("/status")||!productManagement.includes("انتشار محصول")||!productManagement.includes("فعال‌سازی فروشنده لازم است"))throw new Error("Product management must support publishing and explain seller activation requirements");
if(!sellerManagement.includes("/status")||!sellerManagement.includes("فعال‌سازی فروشنده"))throw new Error("Seller management must provide explicit activation controls");
if(!fs.existsSync(storeDirectory))throw new Error("Public store directory route is missing");
if(!fs.readFileSync(storeDirectory,"utf8").includes("/api/public/marketplace"))throw new Error("Public store directory must use real public catalog data");
if(!adminDashboard.includes('/api/dashboard/menu-tree?panel=admin')||adminDashboard.includes("MASTER_MENU")||adminDashboard.includes("const GROUPS=")||!adminDashboard.includes("canonical-panel-grid"))throw new Error("Management dashboard must use the database-driven canonical panel menu");


const identityApi=fs.readFileSync(path.join(root,"apps/api/src/identity.ts"),"utf8");
if(!identityApi.includes("const guardRead=")||!identityApi.includes("const guardWrite="))throw new Error("Identity API must separate read and write authorization");
if(identityApi.includes("requireAuth,guard,"))throw new Error("Identity API contains a route using the unsafe combined authorization guard");
if(!identityApi.includes('router.get("/api/identity/overview",requireAuth,guardRead,'))throw new Error("Identity overview must use read authorization");
if(!identityApi.includes('router.post("/api/identity/roles",requireAuth,guardAdmin,'))throw new Error("Role creation must be restricted to system admins");
if(!identityApi.includes('router.put("/api/identity/roles/:roleKey/permissions",requireAuth,guardAdmin,'))throw new Error("Permission updates must be restricted to system admins");

const identityWorkspace=fs.readFileSync(path.join(root,"apps/web/app/modules/IdentityWorkspace.tsx"),"utf8");
if(!modulePage.includes('"03-users-access": () => <IdentityWorkspace />'))throw new Error("Canonical Panel 03 must use the unified identity workspace");
for(const tab of ["users","profiles","roles","groups","permissions","policies","auth","twofa","sessions","audit"])if(!identityWorkspace.includes('["'+tab+'"'))throw new Error("Panel 03 workspace tab missing: "+tab);
for(const title of ["مدیریت کاربران و حساب‌ها","پروفایل کاربران","نقش‌ها و مسئولیت‌ها","گروه‌های کاربری","کاتالوگ مجوزها و دسترسی‌ها","سیاست‌های امنیتی","احراز هویت دومرحله‌ای","نشست‌ها و دستگاه‌های مجاز","تاریخچه ورود و ممیزی امنیتی"])if(!panelNavigationMigration.includes("'"+title+"'"))throw new Error("Panel 03 child menu missing from database navigation: "+title);
if(fs.existsSync(path.join(root,"apps/web/app/modules/SecurityWorkspace.tsx"))||fs.existsSync(path.join(root,"apps/web/app/modules/SecurityWorkspace.module.css")))throw new Error("Duplicate security workspace must be removed after consolidation");

console.log("Platform integrity OK: 45 modules, 20 database-driven panels, 148 persisted navigation entries, recursive API menu rendering, route registry coverage, unified workflow, approval-gated deployment, artifact secret exclusions, tenant-scoped content, stages 19-45 operational layers, storage, pagination, and activation verified.");
