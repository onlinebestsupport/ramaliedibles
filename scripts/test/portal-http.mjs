import assert from "node:assert/strict";
import mysql from "mysql2/promise";
import bcrypt from "bcryptjs";

if (process.env.MANUS_WEBDEV_TEST_ACTIVE !== "1")
  throw new Error(
    "Run inside manus-webdev-test only; refusing shared database writes."
  );
const base = new URL(process.env.MANUS_WEBDEV_TEST_BASE_URL);
if (base.hostname !== "127.0.0.1" || base.protocol !== "http:")
  throw new Error("Only isolated loopback HTTP is permitted.");
const connection = await mysql.createConnection({
  uri: process.env.DATABASE_URL,
});
async function request(path, input, cookie, query = false) {
  const url = new URL(`/api/trpc/${path}`, base);
  if (query && input !== undefined)
    url.searchParams.set("input", JSON.stringify({ json: input }));
  const response = await fetch(url, {
    method: query ? "GET" : "POST",
    headers: {
      "content-type": "application/json",
      ...(cookie ? { cookie } : {}),
    },
    ...(query ? {} : { body: JSON.stringify({ json: input }) }),
  });
  const payload = await response.json();
  if (payload.error) {
    const error = payload.error.json ?? payload.error;
    throw Object.assign(new Error(`${path}: ${error.message}`), {
      status: response.status,
      code: error.data?.code,
    });
  }
  return {
    data: payload.result.data.json,
    cookie: response.headers.get("set-cookie")?.split(";")[0],
  };
}
const rpc = async (...args) => (await request(...args)).data;
const query = (path, input, cookie) => rpc(path, input, cookie, true);
const account = (email, businessName) => ({
  name: "Isolated distributor",
  email,
  password: "Isolated-password-2026!",
  businessName,
  phone: "9876543210",
  address: "1 Test Road",
  city: "Chennai",
  stateCode: "33",
  pincode: "600001",
});
const png =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+y3a8AAAAASUVORK5CYII=";
try {
  const passwordHash = await bcrypt.hash("Isolated-admin-password-2026!", 10);
  await connection.query(
    "INSERT INTO users (openId,name,email,passwordHash,role,isClient) VALUES ('http-admin','Isolated administrator','ADMIN@example.invalid',?,'admin',0)",
    [passwordHash]
  );
  const [godown] = await connection.query(
    "INSERT INTO godowns (name,active) VALUES ('Isolated HTTP godown',1)"
  );
  const godownId = Number(godown.insertId);
  const [inserted] = await connection.query(
    "INSERT INTO products (sku,name,kind,stockUnit,packSize,packUnit,salePrice,purchasePrice,avgCost,gstRate,visibleToClients,distributorStockLimit,distributorOrderingEnabled) VALUES ('HTTP-OIL','Isolated test oil','finished','pcs',500,'ml',200,99,100,5,1,3,1)"
  );
  const productId = Number(inserted.insertId);
  await connection.query(
    "INSERT INTO stock_ledger (productId,godownId,batchNo,qty,costRate,refType,refNo,txDate) VALUES (?,?,'HTTP-BATCH',10,100,'adjustment','HTTP-OPEN','2026-12-27')",
    [productId, godownId]
  );

  const staff = await request("auth.login", {
    email: "admin@example.invalid",
    password: "Isolated-admin-password-2026!",
  });
  assert.equal(staff.data.success, true);
  assert.ok(staff.cookie);
  assert.equal(staff.data.user.role, "admin");
  assert.equal("passwordHash" in staff.data.user, false);
  const adminCookie = staff.cookie;
  await connection.query(
    "INSERT INTO users (openId,name,email,passwordHash,role,isClient) VALUES ('http-stores','Isolated stores','stores@example.invalid',?,'stores',0)",
    [passwordHash]
  );
  const stores = await request("auth.login", {
    email: "stores@example.invalid",
    password: "Isolated-admin-password-2026!",
  });
  const productInput = {
    sku: "STAFF-PRIVATE",
    name: "Staff private item",
    kind: "finished",
    stockUnit: "pcs",
    density: 0.916,
    gstRate: 5,
    salePrice: 200,
    purchasePrice: 99,
    reorderLevel: 0,
    active: true,
  };
  const privateProduct = await rpc(
    "products.upsert",
    productInput,
    stores.cookie
  );
  assert.equal(
    (await query("storefront.listProducts")).some(
      product => product.id === privateProduct.id
    ),
    false
  );
  await assert.rejects(
    () =>
      rpc(
        "products.upsert",
        { ...productInput, id: privateProduct.id, visibleToClients: true },
        stores.cookie
      ),
    /manufacturer/
  );
  await assert.rejects(
    () =>
      rpc(
        "products.toggleVisibility",
        { id: productId, visible: false },
        stores.cookie
      ),
    /manufacturer/
  );
  await assert.rejects(
    () =>
      rpc(
        "products.upsert",
        { ...productInput, id: productId, distributorStockLimit: 100 },
        stores.cookie
      ),
    /manufacturer/
  );
  console.log(
    "PASS: only manufacturer admin may publish or release stock, and staff-created products stay private"
  );
  const initial = (await query("storefront.listProducts")).find(
    product => product.id === productId
  );
  assert.equal(initial.availableQty, 3);
  assert.equal(initial.orderingEnabled, true);
  for (const field of ["purchasePrice", "avgCost", "godownId"])
    assert.equal(field in initial, false);
  assert.equal(
    (await query("storefront.stockSummary")).find(
      row => row.productId === productId
    ).qty,
    3
  );
  console.log(
    "PASS: real staff login preserves uppercase email and public catalogue exposes only released quantity"
  );

  const input = account("first@example.invalid", "First isolated business");
  const application = await rpc("distributors.submitApplication", input);
  assert.equal(application.status, "pending");
  assert.equal(
    (await rpc("auth.login", { email: input.email, password: input.password }))
      .success,
    false
  );
  await assert.rejects(() =>
    rpc("distributors.placeOrder", { items: [{ productId, quantity: 1 }] })
  );
  assert.equal(
    (
      await rpc("auth.register", {
        name: input.name,
        email: "bypass@example.invalid",
        password: input.password,
      })
    ).success,
    false
  );
  await rpc(
    "distributors.review",
    { id: application.applicationId, decision: "approved" },
    adminCookie
  );
  const approved = await request("auth.login", {
    email: input.email,
    password: input.password,
  });
  assert.equal(approved.data.success, true);
  const clientCookie = approved.cookie;
  assert.ok(clientCookie);
  const user = await query("auth.me", undefined, clientCookie);
  assert.equal(user.approvalStatus, "approved");
  assert.ok(user.customerId);
  assert.equal("passwordHash" in user, false);
  await assert.rejects(() =>
    query("distributors.listApplications", undefined, clientCookie)
  );
  await assert.rejects(() =>
    rpc(
      "products.upsert",
      {
        id: productId,
        sku: "HTTP-OIL",
        name: "Attempt",
        kind: "finished",
        stockUnit: "pcs",
        distributorStockLimit: 100,
      },
      clientCookie
    )
  );
  await assert.rejects(() =>
    rpc(
      "distributors.placeOrder",
      { items: [{ productId, quantity: 1.5 }] },
      clientCookie
    )
  );
  console.log(
    "PASS: pending applicants cannot log in or order; approval enables only distributor access"
  );

  const first = await rpc(
    "distributors.placeOrder",
    { items: [{ productId, quantity: 2 }], notes: "First HTTP order" },
    clientCookie
  );
  assert.equal(Number(first.total), 420);
  const retry = await rpc(
    "distributors.placeOrder",
    { items: [{ productId, quantity: 2 }], notes: "First HTTP order" },
    clientCookie
  );
  assert.equal(retry.id, first.id);
  assert.equal(
    (await query("storefront.listProducts")).find(
      product => product.id === productId
    ).availableQty,
    1
  );
  const concurrent = await Promise.allSettled([
    rpc(
      "distributors.placeOrder",
      { items: [{ productId, quantity: 1 }], notes: "Concurrent A" },
      clientCookie
    ),
    rpc(
      "distributors.placeOrder",
      { items: [{ productId, quantity: 1 }], notes: "Concurrent B" },
      clientCookie
    ),
  ]);
  assert.equal(
    concurrent.filter(result => result.status === "fulfilled").length,
    1
  );
  assert.equal(
    concurrent.filter(result => result.status === "rejected").length,
    1
  );
  const remaining = concurrent.find(
    result => result.status === "fulfilled"
  ).value;
  const soldOut = (await query("storefront.listProducts")).find(
    product => product.id === productId
  );
  assert.equal(soldOut.availableQty, 0);
  assert.equal(soldOut.orderingEnabled, false);
  assert.equal(
    Number(
      (
        await connection.query(
          "SELECT SUM(qtyBase) AS qty FROM distributor_reservations WHERE productId=? AND status='active'",
          [productId]
        )
      )[0][0].qty
    ),
    3
  );
  console.log(
    "PASS: real server-priced GST orders reserve stock, repeated submit is safe and concurrent orders cannot exceed allocation"
  );
  await assert.rejects(
    () =>
      rpc(
        "inventory.adjust",
        {
          productId,
          godownId,
          qty: -8,
          unit: "pcs",
          costRate: 100,
          txDate: "2026-12-27",
        },
        adminCookie
      ),
    /reserved/
  );
  await assert.rejects(
    () =>
      rpc(
        "sales.create",
        {
          docType: "invoice",
          docDate: "2026-12-27",
          customerId: user.customerId,
          godownId,
          placeOfSupplyCode: "33",
          items: [{ productId, enteredQty: 8, enteredUnit: "pcs", rate: 200 }],
        },
        adminCookie
      ),
    /reserved/
  );
  console.log(
    "PASS: inventory issues and unrelated staff invoices cannot consume distributor-held stock"
  );

  const secondInput = account(
    "second@example.invalid",
    "Second isolated business"
  );
  const secondApplication = await rpc(
    "distributors.submitApplication",
    secondInput
  );
  await rpc(
    "distributors.review",
    { id: secondApplication.applicationId, decision: "approved" },
    adminCookie
  );
  const secondLogin = await request("auth.login", {
    email: secondInput.email,
    password: secondInput.password,
  });
  assert.deepEqual(
    await query("distributors.myOrders", undefined, secondLogin.cookie),
    []
  );
  await assert.rejects(() =>
    rpc("distributors.cancelOrder", { id: first.id }, secondLogin.cookie)
  );
  await rpc("distributors.cancelOrder", { id: first.id }, clientCookie);
  assert.equal(
    (await query("storefront.listProducts")).find(
      product => product.id === productId
    ).availableQty,
    2
  );
  const invoice = await rpc(
    "sales.create",
    {
      docType: "invoice",
      docDate: "2026-12-27",
      customerId: user.customerId,
      godownId,
      placeOfSupplyCode: "33",
      sourceDocId: remaining.id,
      items: [
        { productId, enteredQty: 1, enteredUnit: "pcs", rate: 200, gstRate: 5 },
      ],
    },
    adminCookie
  );
  assert.ok(invoice.id);
  const source = (
    await query("distributors.myOrders", undefined, clientCookie)
  ).find(order => order.id === remaining.id);
  assert.equal(source.status, "invoiced");
  await assert.rejects(() =>
    rpc("distributors.cancelOrder", { id: remaining.id }, clientCookie)
  );
  const [afterInvoice] = (
    await connection.query(
      "SELECT distributorStockLimit FROM products WHERE id=?",
      [productId]
    )
  )[0];
  assert.equal(Number(afterInvoice.distributorStockLimit), 2);
  await rpc("sales.cancelInvoice", { id: invoice.id }, adminCookie);
  const [afterCancel] = (
    await connection.query(
      "SELECT distributorStockLimit FROM products WHERE id=?",
      [productId]
    )
  )[0];
  assert.equal(Number(afterCancel.distributorStockLimit), 3);
  console.log(
    "PASS: own-order isolation, cancellation release and staff invoice/cancellation allocation handling"
  );
  const controls = {
    ...productInput,
    id: productId,
    sku: "HTTP-OIL",
    name: "Isolated test oil",
  };
  await rpc(
    "products.upsert",
    { ...controls, distributorOrderingEnabled: false },
    adminCookie
  );
  assert.equal(
    (await query("storefront.listProducts")).find(
      product => product.id === productId
    ).orderingEnabled,
    false
  );
  await assert.rejects(
    () =>
      rpc(
        "distributors.placeOrder",
        { items: [{ productId, quantity: 1 }], notes: "Paused check" },
        clientCookie
      ),
    /paused/
  );
  await rpc(
    "products.upsert",
    {
      ...controls,
      distributorOrderingEnabled: true,
      distributorStockLimit: 0,
      hideWhenOutOfStock: true,
    },
    adminCookie
  );
  assert.equal(
    (await query("storefront.listProducts")).some(
      product => product.id === productId
    ),
    false
  );
  await rpc(
    "products.upsert",
    { ...controls, distributorStockLimit: 3, hideWhenOutOfStock: false },
    adminCookie
  );
  console.log(
    "PASS: manufacturer pause and hide-when-out-of-stock controls are enforced by the real API"
  );

  const image = await rpc(
    "products.uploadImage",
    { productId, view: "front", mimeType: "image/png", base64: png },
    adminCookie
  );
  assert.match(image.url, /^\/api\/product-images\//);
  const photo = await fetch(new URL(image.url, base));
  assert.equal(photo.status, 200);
  assert.match(photo.headers.get("content-type"), /^image\/png/);
  const data = new Uint8Array(await photo.arrayBuffer());
  assert.equal(data[0], 137);
  await assert.rejects(() =>
    rpc(
      "products.uploadImage",
      {
        productId,
        view: "back",
        mimeType: "image/png",
        base64: Buffer.from("<svg></svg>").toString("base64"),
      },
      adminCookie
    )
  );
  await connection.query("UPDATE products SET visibleToClients=0 WHERE id=?", [
    productId,
  ]);
  assert.equal((await fetch(new URL(image.url, base))).status, 404);
  assert.equal(
    (
      await fetch(new URL(image.url, base), {
        headers: { cookie: adminCookie },
      })
    ).status,
    200
  );
  await assert.rejects(() =>
    query("storefront.productById", { id: productId })
  );
  assert.equal(
    (await query("storefront.listProducts")).some(
      product => product.id === productId
    ),
    false
  );
  console.log(
    "PASS: durable raster images, invalid-upload rejection and published/hidden media access"
  );
  const legacy = account("legacy@example.invalid", "Legacy isolated business");
  const legacyHash = await bcrypt.hash(legacy.password, 10);
  await connection.query(
    "INSERT INTO users (openId,email,passwordHash,role,isClient) VALUES ('http-legacy','LEGACY@example.invalid',?,'user',1)",
    [legacyHash]
  );
  await assert.rejects(() =>
    rpc("distributors.submitApplication", {
      ...legacy,
      password: "Wrong-password-2026!",
    })
  );
  const completed = await rpc("distributors.submitApplication", legacy);
  assert.equal(completed.status, "pending");
  await rpc(
    "distributors.review",
    {
      id: completed.applicationId,
      decision: "rejected",
      reason: "Isolated rejection test",
    },
    adminCookie
  );
  assert.equal(
    (
      await rpc("auth.login", {
        email: legacy.email,
        password: legacy.password,
      })
    ).success,
    false
  );
  assert.equal(
    (
      await connection.query(
        "SELECT passwordHash FROM users WHERE openId='http-legacy'"
      )
    )[0][0].passwordHash,
    legacyHash
  );
  await connection.query(
    "UPDATE users SET approvalStatus='rejected' WHERE id=?",
    [user.id]
  );
  assert.equal(await query("auth.me", undefined, clientCookie), null);
  await assert.rejects(() =>
    query("distributors.myOrders", undefined, clientCookie)
  );
  console.log(
    "PASS: legacy clients prove existing passwords, rejection prevents login and old unapproved sessions are invalidated"
  );

  for (const route of [
    "/",
    "/store",
    "/client-auth",
    "/staff-login",
    "/portal",
    "/distributors",
  ]) {
    const response = await fetch(new URL(route, base));
    assert.equal(response.status, 200);
    assert.match(await response.text(), /<html/i);
  }
  console.log(
    "PASS: public, application, portal and staff SPA routes return the production frontend"
  );
} finally {
  await connection.end();
}
