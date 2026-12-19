import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import nodemailer from "nodemailer";

let transporter;

function getPortraitImageDataUri() {
  try {
    const portraitPath = join(
      dirname(fileURLToPath(import.meta.url)),
      "../client/src/assets/img/IMG-20261030-WA0013 (1).jpg",
    );
    const image = readFileSync(portraitPath);
    return `data:image/jpeg;base64,${image.toString("base64")}`;
  } catch {
    return "";
  }
}

function getTransporter() {
  if (transporter) return transporter;

  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD } = process.env;
  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASSWORD) {
    throw new Error(
      "SMTP_HOST, SMTP_PORT, SMTP_USER, and SMTP_PASSWORD must be configured.",
    );
  }

  transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: Number(SMTP_PORT),
    secure: process.env.SMTP_SECURE === "true",
    auth: { user: SMTP_USER, pass: SMTP_PASSWORD },
    pool: true,
    maxConnections: 5,
    connectionTimeout: 20000,
    greetingTimeout: 20000,
    socketTimeout: 30000,
  });
  return transporter;
}

function getEmailProvider() {
  const provider = process.env.EMAIL_PROVIDER?.trim().toLowerCase() || "smtp";
  if (!["smtp", "resend"].includes(provider)) {
    const error = new Error("EMAIL_PROVIDER must be either smtp or resend.");
    error.code = "EEMAILCONFIG";
    throw error;
  }
  return provider;
}

async function sendEmail(message) {
  if (getEmailProvider() === "smtp") {
    await getTransporter().sendMail(message);
    return;
  }

  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    const error = new Error(
      "RESEND_API_KEY must be configured when EMAIL_PROVIDER=resend.",
    );
    error.code = "ERESENDCONFIG";
    throw error;
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(message),
    signal: AbortSignal.timeout(20000),
  });
  const responseText = await response.text();
  let responseBody = {};
  try {
    responseBody = responseText ? JSON.parse(responseText) : {};
  } catch {
    responseBody = {};
  }

  if (!response.ok) {
    const error = new Error(
      typeof responseBody.message === "string"
        ? `Resend API rejected email: ${responseBody.message}`
        : `Resend API request failed with status ${response.status}.`,
    );
    error.code = "ERESEND";
    error.responseCode = response.status;
    throw error;
  }
}

function escapeHtml(value) {
  return String(value).replace(
    /[&<>"']/g,
    (character) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[character],
  );
}

function sender() {
  const isResend = getEmailProvider() === "resend";
  const configuredFrom = process.env.EMAIL_FROM?.trim();
  const configuredAddress = configuredFrom?.match(/<([^<>]+)>/)?.[1];
  const address =
    configuredAddress ||
    (configuredFrom?.includes("@")
      ? configuredFrom
      : isResend
        ? undefined
        : process.env.SMTP_USER);

  if (!address || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
    const error = new Error(
      isResend
        ? "Set EMAIL_FROM to a verified email address for Resend."
        : "Set EMAIL_FROM to a valid email address or configure a valid SMTP_USER.",
    );
    if (isResend) error.code = "ERESENDCONFIG";
    throw error;
  }
  return `"Christ In-you Christian Centre" <${address}>`;
}

function emailLayout({ preheader, content, siteUrl }) {
  const portraitImage = getPortraitImageDataUri();
  const headerMarkup = portraitImage
    ? `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 12px;"><tr><td style="width:68px;height:68px;border-radius:50%;overflow:hidden;border:2px solid rgba(230,198,150,0.8);background-color:#ffffff;vertical-align:middle;"><img src="${portraitImage}" alt="Christ In-you Christian Centre pastor" width="68" height="68" style="display:block;width:68px;height:68px;border-radius:50%;object-fit:cover;" /></td></tr></table>`
    : "";

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="x-apple-disable-message-reformatting">
    <title>Christ In-you Christian Centre</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f3f5f2;font-family:Arial,Helvetica,sans-serif;color:#26312d;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapeHtml(preheader)}</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:#f3f5f2;">
      <tr>
        <td align="center" style="padding:32px 14px;">
          <table role="presentation" width="600" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:600px;background-color:#ffffff;border:1px solid #e6eae5;">
            <tr>
              <td style="padding:25px 32px;background-color:#1d3029;">
                ${headerMarkup}
                <p style="margin:0;color:#e6c696;font-size:10px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;">Christ In-you</p>
                <p style="margin:5px 0 0;color:#ffffff;font-family:Georgia,'Times New Roman',serif;font-size:20px;">Christian Centre</p>
              </td>
            </tr>
            <tr>
              <td style="padding:34px 32px 30px;">${content}</td>
            </tr>
            <tr>
              <td style="padding:22px 32px;background-color:#f7f6f2;border-top:1px solid #e9ece7;">
                <p style="margin:0 0 6px;color:#526159;font-size:12px;font-weight:bold;">Christ In-you Christian Centre</p>
                <p style="margin:0 0 12px;color:#758078;font-size:11px;line-height:1.6;">Magboro, Ogun State, Nigeria</p>
                <a href="${escapeHtml(siteUrl)}" style="color:#42604f;font-size:11px;text-decoration:underline;">Visit our website</a>
              </td>
            </tr>
          </table>
          <p style="margin:16px 0 0;color:#89928c;font-size:10px;line-height:1.5;">You are receiving this message from Christ In-you Christian Centre.</p>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function paragraph(text) {
  return `<p style="margin:0 0 18px;color:#5e6962;font-size:14px;line-height:1.75;">${text}</p>`;
}

function heading(text) {
  return `<h1 style="margin:0 0 16px;color:#263d34;font-family:Georgia,'Times New Roman',serif;font-size:26px;font-weight:normal;line-height:1.3;">${text}</h1>`;
}

function button(href, label) {
  return `<table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:24px 0;"><tr><td bgcolor="#263d34" style="border-radius:3px;"><a href="${escapeHtml(href)}" style="display:inline-block;padding:14px 22px;color:#ffffff;font-size:13px;font-weight:bold;text-decoration:none;">${escapeHtml(label)}</a></td></tr></table>`;
}

export function closeEmailTransporter() {
  transporter?.close();
  transporter = undefined;
}

export async function sendOwnerPasswordEmail({ name, email, password }) {
  const siteUrl = process.env.SITE_URL || "http://localhost:5173";
  const loginUrl = `${siteUrl.replace(/\/+$/, "")}/owner/login`;
  const content = [
    `<p style="margin:0 0 10px;color:#997346;font-size:10px;font-weight:bold;letter-spacing:1.5px;text-transform:uppercase;">Owner account</p>`,
    heading("Your sermon update login"),
    paragraph(
      `Hello ${escapeHtml(name)}, your owner access is ready. Use the details below to sign in and manage sermons.`,
    ),
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:22px 0;background-color:#f7f6f2;border-left:3px solid #d7ad70;"><tr><td style="padding:17px 19px;"><p style="margin:0 0 10px;color:#6b7470;font-size:11px;">OWNER EMAIL</p><p style="margin:0 0 18px;color:#26312d;font-size:14px;font-weight:bold;">${escapeHtml(email)}</p><p style="margin:0 0 8px;color:#6b7470;font-size:11px;">TEMPORARY PASSWORD</p><p style="margin:0;color:#263d34;font-family:monospace;font-size:24px;font-weight:bold;letter-spacing:4px;">${escapeHtml(password)}</p></td></tr></table>`,
    button(loginUrl, "Open owner sign in"),
    paragraph(
      '<strong style="color:#26312d;">Keep this password private.</strong> Anyone with it can access the sermon posting area.',
    ),
  ].join("");

  await sendEmail({
    from: sender(),
    to: email,
    subject: "Your Christ In-you Christian Centre website access",
    text: `Hello ${name},\n\nYour sermon update login is ready.\n\nOwner email: ${email}\nTemporary 8-digit password: ${password}\n\nSign in at ${loginUrl}. Please keep this password private.`,
    html: emailLayout({
      preheader: "Your sermon update login details are ready.",
      content,
      siteUrl,
    }),
  });
}

export async function sendSubscriberWelcomeEmail({ name, email }) {
  const siteUrl = process.env.SITE_URL || "http://localhost:5173";
  const content = [
    `<p style="margin:0 0 10px;color:#997346;font-size:10px;font-weight:bold;letter-spacing:1.5px;text-transform:uppercase;">A note of appreciation</p>`,
    heading(`Thank you, ${escapeHtml(name)}.`),
    paragraph(
      "Thank you for subscribing to sermon updates from Christ In-you Christian Centre. We truly appreciate you being part of our community.",
    ),
    paragraph(
      "Whenever a new message is posted, we’ll send it straight to your inbox so you can watch, listen, and share.",
    ),
    button(siteUrl, "Visit our website"),
    `<p style="margin:24px 0 0;color:#526159;font-family:Georgia,'Times New Roman',serif;font-size:16px;line-height:1.6;">With appreciation,<br>Christ In-you Christian Centre</p>`,
  ].join("");

  await sendEmail({
    from: sender(),
    to: email,
    subject: "Thank you for subscribing to sermon updates",
    text: `Hello ${name},\n\nThank you for subscribing to sermon updates from Christ In-you Christian Centre. We truly appreciate you being part of our community. We’ll email you whenever a new message is posted.\n\nWith appreciation,\nChrist In-you Christian Centre\n${siteUrl}`,
    html: emailLayout({
      preheader: "We appreciate you joining our sermon update community.",
      content,
      siteUrl,
    }),
  });
}

export async function sendSermonEmail({ name, email, sermon }) {
  const siteUrl = process.env.SITE_URL || "http://localhost:5173";
  const content = [
    `<p style="margin:0 0 10px;color:#997346;font-size:10px;font-weight:bold;letter-spacing:1.5px;text-transform:uppercase;">A new message is here</p>`,
    heading("A new sermon for you"),
    paragraph(
      `Hello ${escapeHtml(name)}, a new sermon has been posted by Christ In-you Christian Centre.`,
    ),
    `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:22px 0;background-color:#f7f6f2;border-left:3px solid #d7ad70;"><tr><td style="padding:18px 20px;"><p style="margin:0;color:#263d34;font-family:Georgia,'Times New Roman',serif;font-size:20px;font-weight:bold;line-height:1.4;">${escapeHtml(sermon.title)}</p><p style="margin:8px 0 0;color:#758078;font-size:11px;">Christ In-you Christian Centre</p></td></tr></table>`,
    button(sermon.url, "Watch or listen to the sermon"),
    paragraph(
      "We hope this message encourages you. Thank you for being part of our community.",
    ),
  ].join("");

  await sendEmail({
    from: sender(),
    to: email,
    subject: `New sermon: ${sermon.title}`,
    text: `Hello ${name},\n\nA new sermon has been posted: ${sermon.title}\n\nWatch or listen here: ${sermon.url}\n\nChrist In-you Christian Centre · Magboro, Ogun State`,
    html: emailLayout({
      preheader: `A new sermon is available: ${sermon.title}`,
      content,
      siteUrl,
    }),
  });
}
