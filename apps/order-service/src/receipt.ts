import path from 'node:path';
import ejs from 'ejs';
import nodemailer from 'nodemailer';

type Receipt = {
  id: string;
  totalCents: number;
  shippingAddress: string;
  items: { title: string; quantity: number; subtotalCents: number; discountCents: number }[];
  user: { email: string; name: string };
};

export const sendOrderReceipt = async (order: Receipt) => {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    console.warn(`Receipt for order ${order.id} awaits SMTP configuration.`);
    return false;
  }
  const html = await ejs.renderFile(
    path.join(__dirname, 'utils', 'email-templates', 'order-confirmation.ejs'),
    { order, total: (order.totalCents / 100).toFixed(2) }
  );
  const transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  await transport.sendMail({
    from: { name: 'EShop', address: process.env.SMTP_USER },
    to: order.user.email,
    subject: `Your EShop order ${order.id.slice(-8)} is confirmed`,
    html,
  });
  return true;
};
