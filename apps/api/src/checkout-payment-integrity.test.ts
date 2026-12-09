import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";

const checkoutSource=fs.readFileSync(new URL("./domain-checkout.ts",import.meta.url),"utf8");

test("payment idempotency keys cannot be reused across different orders",()=>{
 assert.ok(checkoutSource.includes('existing.rows[0].order_id!==o.rows[0].id'));
 assert.ok(checkoutSource.includes('کلید یکتای پرداخت قبلاً برای سفارش دیگری استفاده شده است'));
});

test("an order with a pending or authorized payment reuses the active attempt",()=>{
 assert.ok(checkoutSource.includes("status in ('pending','authorized') order by created_at desc limit 1 for update"));
 assert.ok(checkoutSource.includes("activeAttempt.rows[0].redirect_url||null"));
 assert.ok(checkoutSource.includes("idempotent:true"));
});


test("payment provider verification runs after releasing the initial database transaction",()=>{
 const providerCall=checkoutSource.indexOf("verified=await provider.verifyPayment");
 const initialCommit=checkoutSource.lastIndexOf('await client.query("commit")',providerCall);
 const phaseTwoBegin=checkoutSource.indexOf('await client.query("begin")',providerCall);
 assert.ok(providerCall>0);
 assert.ok(initialCommit>=0&&initialCommit<providerCall);
 assert.ok(phaseTwoBegin>providerCall);
});

test("payment verification reacquires order lock before payment lock",()=>{
 const providerCall=checkoutSource.indexOf("verified=await provider.verifyPayment");
 const orderLock=checkoutSource.indexOf('const currentOrder=await client.query("select id,status,reservation_expires_at',providerCall);
 const paymentLock=checkoutSource.indexOf('const current=await client.query("select p.*',providerCall);
 assert.ok(orderLock>providerCall);
 assert.ok(paymentLock>orderLock);
});


test("tenant-scoped payment idempotency keys are serialized before lookup",()=>{
 const lock=checkoutSource.indexOf("pg_advisory_xact_lock(hashtext($1),hashtext($2))");
 const lookup=checkoutSource.indexOf('select * from marketplace_payments where tenant_id=$1 and idempotency_key=$2');
 assert.ok(lock>=0);
 assert.ok(lookup>lock);
});


test("full refund journal reverses the original carrier payable and shipping entries",()=>{
 const refundStart=checkoutSource.indexOf('checkoutRouter.post("/api/marketplace/orders/:id/refund"');
 const cancelStart=checkoutSource.indexOf('checkoutRouter.post("/api/marketplace/orders/:id/cancel"',refundStart);
 const refundRoute=checkoutSource.slice(refundStart,cancelStart);
 assert.ok(refundRoute.includes('accountCode:"2201",accountName:"بستانکاران شرکت‌های حمل",accountType:"liability",debit:refundCarrierCost'));
 assert.ok(refundRoute.includes('accountCode:"4201",accountName:"درآمد خدمات حمل",accountType:"revenue",debit:refundCustomerShipping-refundCarrierCost'));
 assert.ok(refundRoute.includes('accountCode:"5201",accountName:"هزینه مازاد حمل سفارش",accountType:"expense",credit:refundCarrierCost-refundCustomerShipping'));
 assert.ok(!refundRoute.includes('accountCode:"5202"'));
});

test("refund ledger amount must match the captured order payment",()=>{
 assert.ok(checkoutSource.includes('Math.abs(Number(payment.rows[0].amount)-Number(order.total_amount))>0.005'));
 assert.ok(checkoutSource.includes("مبلغ پرداخت با مبلغ نهایی سفارش یکسان نیست"));
});


test("refund amount consistency is checked before any external refund request",()=>{
 const refundStart=checkoutSource.indexOf('checkoutRouter.post("/api/marketplace/orders/:id/refund"');
 const cancelStart=checkoutSource.indexOf('checkoutRouter.post("/api/marketplace/orders/:id/cancel"',refundStart);
 const refundRoute=checkoutSource.slice(refundStart,cancelStart);
 const amountGuard=refundRoute.indexOf('Math.abs(Number(payment.rows[0].amount)-Number(order.total_amount))>0.005');
 const providerCall=refundRoute.indexOf("provider.refundPayment");
 const creditRestore=refundRoute.indexOf("available_amount=available_amount+$1");
 assert.ok(amountGuard>=0);
 assert.ok(providerCall>amountGuard);
 assert.ok(creditRestore>amountGuard);
});


test("refund provider calls run outside database transactions with a durable pending operation",()=>{
 const refundStart=checkoutSource.indexOf('checkoutRouter.post("/api/marketplace/orders/:id/refund"');
 const cancelStart=checkoutSource.indexOf('checkoutRouter.post("/api/marketplace/orders/:id/cancel"',refundStart);
 const route=checkoutSource.slice(refundStart,cancelStart);
 const pendingInsert=route.indexOf("insert into marketplace_refunds(tenant_id,order_id,payment_id,refund_no,amount,reason,status,provider_code,provider_transaction_id,provider_idempotency_key");
 const providerCall=route.indexOf("provider.refundPayment");
 const release=route.indexOf("client.release();client=undefined;",pendingInsert);
 const reacquire=route.indexOf("client=await pool.connect();",providerCall);
 const phaseTwoBegin=route.indexOf('await client.query("begin")',reacquire);
 assert.ok(pendingInsert>=0);
 assert.ok(release>pendingInsert);
 assert.ok(providerCall>release);
 assert.ok(reacquire>providerCall);
 assert.ok(phaseTwoBegin>reacquire);
});

test("refund retries reuse a stable provider idempotency key and keep uncertain results pending",()=>{
 const refundStart=checkoutSource.indexOf('checkoutRouter.post("/api/marketplace/orders/:id/refund"');
 const cancelStart=checkoutSource.indexOf('checkoutRouter.post("/api/marketplace/orders/:id/cancel"',refundStart);
 const route=checkoutSource.slice(refundStart,cancelStart);
 assert.ok(route.includes('const providerIdempotencyKey="marketplace-refund-"+payment.rows[0].id'));
 assert.ok(route.includes('idempotencyKey:providerIdempotencyKey'));
 assert.ok(route.includes('status:"pending"'));
 assert.ok(route.includes('return res.status(202).json({status:"pending",refundId:refundOperationId'));
 assert.ok(route.includes('provider_idempotency_key!==providerIdempotencyKey'));
});

test("refund settlement and ledger changes are deferred until after provider confirmation",()=>{
 const refundStart=checkoutSource.indexOf('checkoutRouter.post("/api/marketplace/orders/:id/refund"');
 const cancelStart=checkoutSource.indexOf('checkoutRouter.post("/api/marketplace/orders/:id/cancel"',refundStart);
 const route=checkoutSource.slice(refundStart,cancelStart);
 const providerCall=route.indexOf("provider.refundPayment");
 const settlementMutation=route.indexOf('delete from seller_settlement_items');
 const refundJournal=route.indexOf("postLedgerEntry(client,{tenantId:t.id,entryNo:\"REF-\"");
 assert.ok(providerCall>=0);
 assert.ok(settlementMutation>providerCall);
 assert.ok(refundJournal>providerCall);
});
