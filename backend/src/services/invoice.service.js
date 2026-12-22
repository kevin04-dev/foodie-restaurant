// Branded PDF receipt / invoice generation with PDFKit.
// Renders restaurant branding, transaction reference, itemised lines (including
// variant + extras + removed ingredients), tax, loyalty and payment details.
import PDFDocument from "pdfkit";

const hex = (c, fallback) => (/^#[0-9a-fA-F]{6}$/.test(c || "") ? c : fallback);

export function invoicePdf(order, items, restaurant) {
  return new Promise((resolve) => {
    const doc = new PDFDocument({ margin: 50, size: "A4" });
    const chunks = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));

    const brand = hex(restaurant?.primaryColor, "#f97316");
    const currency = restaurant?.currency || "KES";
    const money = (v) =>
      `${currency} ${Number(v ?? 0).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const pageW = doc.page.width;
    const right = pageW - 50;

    // ---- Branded header band ----
    doc.rect(0, 0, pageW, 92).fill(brand);
    doc
      .fillColor("#ffffff")
      .fontSize(22)
      .font("Helvetica-Bold")
      .text(restaurant?.name || "Restaurant", 50, 30, { width: pageW - 100 });
    doc
      .fontSize(9)
      .font("Helvetica")
      .text(
        [
          restaurant?.address,
          restaurant?.phone,
          restaurant?.email,
          restaurant?.taxNumber ? `PIN: ${restaurant.taxNumber}` : null,
        ]
          .filter(Boolean)
          .join("  •  "),
        50,
        60,
        { width: pageW - 100 },
      );

    doc.fillColor("#111111").font("Helvetica-Bold").fontSize(16);
    doc.text(
      order.status === "CANCELLED" ? "VOID RECEIPT" : "RECEIPT / TAX INVOICE",
      50,
      120,
    );
    doc.font("Helvetica").fontSize(10).fillColor("#555");
    doc.text(
      `Receipt No: ${order.transactionRef || order.orderNumber}`,
      50,
      146,
    );
    doc.text(`Order No: ${order.orderNumber}`, 50, 160);
    doc.text(`Date: ${new Date(order.createdAt).toLocaleString()}`, 50, 174);
    doc.text(
      `Type: ${String(order.orderType || "DELIVERY").replaceAll("_", " ")}`,
      50,
      188,
    );
    if (order.table) doc.text(`Table: ${order.table.label}`, 50, 202);

    // Customer block (right).
    const customerName =
      order.customer?.user?.name ||
      order.customerName ||
      "Walk-in / Dine-in customer";
    doc
      .fillColor("#111")
      .font("Helvetica-Bold")
      .fontSize(10)
      .text("Billed to", 330, 146);
    doc.font("Helvetica").fillColor("#333");
    doc.text(customerName, 330, 160, { width: right - 330 });
    if (order.customer?.user?.email)
      doc.text(order.customer.user.email, 330, 174, { width: right - 330 });
    if (order.customer?.user?.phone)
      doc.text(order.customer.user.phone, 330, 188, { width: right - 330 });
    if (order.deliveryAddress)
      doc.text(order.deliveryAddress, 330, 202, { width: right - 330 });

    // ---- Items table ----
    let y = 236;
    const colItem = 50;
    const colQty = 330;
    const colPrice = 380;
    const colTotal = 450;

    doc.rect(50, y, pageW - 100, 22).fill("#f2f2f2");
    doc.fillColor("#111").font("Helvetica-Bold").fontSize(9);
    doc.text("ITEM", colItem + 6, y + 7);
    doc.text("QTY", colQty, y + 7, { width: 40, align: "center" });
    doc.text("UNIT", colPrice, y + 7, { width: 60, align: "right" });
    doc.text("TOTAL", colTotal, y + 7, {
      width: right - colTotal,
      align: "right",
    });
    y += 28;

    doc.font("Helvetica").fontSize(9);
    for (const i of items) {
      const details = [];
      if (i.variantName) details.push(i.variantName);
      if (i.extrasNames?.length) details.push(`+ ${i.extrasNames.join(", ")}`);
      if (i.removedIngredients?.length)
        details.push(`no ${i.removedIngredients.join(", ")}`);
      if (i.notes) details.push(`Note: ${i.notes}`);

      doc
        .fillColor("#111")
        .font("Helvetica-Bold")
        .text(i.productName, colItem + 6, y, { width: 260 });
      doc.font("Helvetica").fillColor("#555");
      if (details.length)
        doc.text(details.join(" · "), colItem + 6, y + 12, { width: 260 });
      doc
        .fillColor("#111")
        .font("Helvetica")
        .text(String(i.quantity), colQty, y, { width: 40, align: "center" });
      doc.text(money(i.unitPrice), colPrice, y, { width: 60, align: "right" });
      doc.text(money(i.lineTotal), colTotal, y, {
        width: right - colTotal,
        align: "right",
      });
      y += details.length ? 30 : 18;
      if (y > 720) {
        doc.addPage();
        y = 60;
      }
    }

    // ---- Totals ----
    y += 8;
    doc.moveTo(300, y).lineTo(right, y).strokeColor("#ddd").stroke();
    y += 10;
    const line = (label, value, bold, color) => {
      doc
        .font(bold ? "Helvetica-Bold" : "Helvetica")
        .fontSize(bold ? 11 : 9)
        .fillColor(color || "#333");
      doc.text(label, 300, y, { width: 140, align: "left" });
      doc.text(value, colTotal, y, { width: right - colTotal, align: "right" });
      y += bold ? 20 : 16;
    };
    line("Subtotal", money(order.subtotal));
    if (Number(order.deliveryFee) > 0)
      line("Delivery fee", money(order.deliveryFee));
    if (Number(order.discountAmount) > 0)
      line("Coupon discount", `-${money(order.discountAmount)}`);
    if (Number(order.loyaltyDiscount) > 0)
      line("Loyalty redemption", `-${money(order.loyaltyDiscount)}`);
    if (order.taxAmount != null && Number(order.taxAmount) > 0)
      line(
        `Tax (${Math.round(Number(order.taxRate || 0) * 100)}%)`,
        money(order.taxAmount),
      );
    doc.moveTo(300, y).lineTo(right, y).strokeColor("#ccc").stroke();
    y += 10;
    line("TOTAL", money(order.totalAmount), true, "#111");

    // ---- Payment + loyalty ----
    y += 6;
    doc.font("Helvetica").fontSize(9).fillColor("#555");
    doc.text(
      `Payment: ${String(order.paymentMethod || "").replaceAll("_", " ")} — ${order.paymentStatus}`,
      50,
      y,
    );
    y += 14;
    const payment = order.payments?.[0];
    if (payment?.mpesaReceiptNumber) {
      doc.text(`M-Pesa receipt: ${payment.mpesaReceiptNumber}`, 50, y);
      y += 14;
    }
    if (payment?.paidAt) {
      doc.text(`Paid: ${new Date(payment.paidAt).toLocaleString()}`, 50, y);
      y += 14;
    }
    if (Number(order.loyaltyPointsEarned) > 0) {
      doc.text(`Loyalty points earned: ${order.loyaltyPointsEarned}`, 50, y);
      y += 14;
    }
    if (order.cashierUserId) {
      doc.text(`Served by cashier: ${order.cashierUserId.slice(0, 8)}`, 50, y);
      y += 14;
    }

    // ---- Footer ----
    doc
      .fontSize(8)
      .fillColor("#999")
      .text(
        order.receiptFooter || "Thank you for your business.",
        50,
        770,
        { width: pageW - 100, align: "center" },
      );
    doc.text(`Generated ${new Date().toLocaleString()}`, 50, 784, {
      width: pageW - 100,
      align: "center",
    });

    doc.end();
  });
}
