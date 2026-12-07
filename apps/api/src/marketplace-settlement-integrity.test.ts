import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";

const marketplaceSource=fs.readFileSync(new URL("./domain-marketplace.ts",import.meta.url),"utf8");
const settlementSource=fs.readFileSync(new URL("./domain-settlement.ts",import.meta.url),"utf8");
const checkoutSource=fs.readFileSync(new URL("./domain-checkout.ts",import.meta.url),"utf8");

test("seller settlement list has one canonical finance-aware route",()=>{
 assert.ok(!marketplaceSource.includes('domainMarketplaceRouter.get("/api/marketplace/settlements"'));
 assert.equal((settlementSource.match(/settlementRouter\.get\("\/api\/marketplace\/settlements"/g)||[]).length,1);
 assert.ok(settlementSource.includes("bankAccounts:banks.rows"));
 assert.ok(settlementSource.includes("summary:summary.rows"));
});

test("settlement generation selects only paid, unsettled orders inside the active tenant",()=>{
 assert.ok(settlementSource.includes("o.tenant_id=$1"));
 assert.ok(settlementSource.includes("o.status='paid'"));
 assert.ok(settlementSource.includes("not exists(select 1 from seller_settlement_items"));
 assert.ok(settlementSource.includes("order by o.created_at for update"));
});

test("settlement generation keeps seller and currency groups separate",()=>{
 assert.ok(settlementSource.includes("bySellerCurrency"));
 assert.ok(settlementSource.includes('const key=o.seller_id+"::"+currency'));
 assert.ok(settlementSource.includes("currency"));
});

test("seller settlement payment uses tenant-scoped idempotency keys",()=>{
 assert.ok(settlementSource.includes("idempotency_key=$2"));
 assert.ok(settlementSource.includes("where tenant_id=$1 and idempotency_key=$2"));
 assert.ok(settlementSource.includes("کلید یکتای پرداخت برای تسویه دیگری استفاده شده است"));
});

test("marketplace mutation routes are registered once",()=>{
 const routeCounts=new Map();
 for(const match of marketplaceSource.matchAll(/domainMarketplaceRouter\.(get|post|patch|put|delete)\("([^"]+)"/g)){
  const route=match[1]+" "+match[2];
  routeCounts.set(route,(routeCounts.get(route)||0)+1);
 }
 for(const route of [
  "patch /api/marketplace/sellers/:id/status",
  "patch /api/marketplace/stores/:id/status",
  "patch /api/marketplace/products/:id",
  "patch /api/marketplace/products/:id/inventory",
  "patch /api/marketplace/products/:id/status"
 ])assert.equal(routeCounts.get(route),1,"duplicate marketplace route: "+route);
});
test("live and persisted reference catalogs use distinct canonical routes",()=>{
 assert.equal(marketplaceSource.split('domainMarketplaceRouter.get("/api/marketplace/digikala-catalog"').length-1,1);
 assert.equal(marketplaceSource.split('domainMarketplaceRouter.get("/api/marketplace/reference-catalog"').length-1,1);
 assert.ok(marketplaceSource.includes('sourceStatus:catalog.sourceStatus'));
 assert.ok(marketplaceSource.includes('sourceStatus:r.rowCount?"stored":"empty"'));
});

test("seller settlement generation has one canonical implementation",()=>{
 const platformOperationsSource=fs.readFileSync(new URL("./platform-operations.ts",import.meta.url),"utf8");
 assert.equal(settlementSource.split('settlementRouter.post("/api/marketplace/settlements/generate"').length-1,1);
 assert.equal(platformOperationsSource.split('platformOperationsRouter.post("/api/marketplace/settlements/generate"').length-1,0);
 assert.ok(settlementSource.includes("o.status='paid'"));
 assert.ok(settlementSource.includes("not exists(select 1 from seller_settlement_items"));
});

test("credit marketplace payment verification posts to receivables, not cash",()=>{
 const checkoutSource=fs.readFileSync(new URL("./domain-checkout.ts",import.meta.url),"utf8");
 assert.ok(checkoutSource.includes('payment.method==="credit"||payment.provider_code==="credit_facility"'));
 assert.ok(checkoutSource.includes('{accountCode:"1201",accountName:"مطالبات اعتباری مشتریان",accountType:"asset",debit:Number(payment.amount)}'));
 assert.ok(checkoutSource.includes('{accountCode:"1101",accountName:"حساب پرداخت‌های پلتفرم",accountType:"asset",debit:Number(payment.amount)}'));
});


test("refund before seller payout updates or cancels the approved accounting payable",()=>{
 assert.ok(checkoutSource.includes("ss.payable_id"));
 assert.ok(checkoutSource.includes("update accounting_receivable_payables set original_amount=$1"));
 assert.ok(checkoutSource.includes("set status='cancelled',updated_at=now() where id=$1 and tenant_id=$2 and settled_amount=0"));
 assert.ok(checkoutSource.includes("payableAdjustment"));
});

test("refund refuses partially paid aggregate settlements until order allocation is reconciled",()=>{
 const guard=checkoutSource.indexOf('linked.status==="partially_paid"');
 const provider=checkoutSource.indexOf("provider.refundPayment",guard);
 assert.ok(guard>=0);
 assert.ok(provider>guard);
 assert.ok(checkoutSource.includes("ابتدا تخصیص پرداخت‌های آن تسویه را تعیین تکلیف کنید"));
});


test("seller settlement merchandise gross excludes separately tracked customer shipping",()=>{
 assert.ok(settlementSource.includes("const gross=rows.reduce((a,o)=>a+Number(o.subtotal),0)"));
 assert.ok(settlementSource.includes("o.subtotal,o.commission_amount,o.seller_payable,Math.max(0,Number(o.shipping_amount||0))"));
 assert.ok(!settlementSource.includes("const gross=rows.reduce((a,o)=>a+Number(o.total_amount),0)"));
});
