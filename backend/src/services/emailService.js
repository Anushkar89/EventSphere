import nodemailer from "nodemailer";
import env from "../config/env.js";

const isEmailConfigured = Boolean(
  env.smtpHost && env.smtpUser && env.smtpPass && env.smtpFrom
);

let transporter = null;

const getTransporter = () => {
  if (!isEmailConfigured) {
    return null;
  }
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpSecure,
      auth: {
        user: env.smtpUser,
        pass: env.smtpPass,
      },
    });
  }
  return transporter;
};

const escapeHtml = (value) =>
  String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const buildEmailTemplate = (heading, bodyLines) => {
  const paragraphs = bodyLines
    .map(
      (line) =>
        `<p style="margin:0 0 12px;color:#3e4f63;font-size:14px;line-height:1.6;">${escapeHtml(line)}</p>`
    )
    .join("");
  return `
    <div style="font-family:Arial,sans-serif;background:#faf8f2;padding:24px;">
      <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e6dfd1;border-radius:12px;overflow:hidden;">
        <div style="background:#1d3553;padding:20px 24px;border-bottom:4px solid #d78c39;">
          <strong style="color:#ffffff;font-size:20px;">Event<span style="color:#f1c17e;">Sphere</span></strong>
        </div>
        <div style="padding:24px;">
          <h2 style="margin:0 0 14px;color:#1d3553;font-size:19px;">${escapeHtml(heading)}</h2>
          ${paragraphs}
          <p style="margin:20px 0 0;font-size:12px;color:#84909e;">This is an automated message from EventSphere.</p>
        </div>
      </div>
    </div>
  `;
};

const sendEmail = async ({ to, subject, heading, lines }) => {
  const client = getTransporter();
  if (!client) {
    return { sent: false, status: "not_configured" };
  }
  if (!to || !subject) {
    return { sent: false, status: "invalid_recipient" };
  }

  try {
    await client.sendMail({
      from: env.smtpFrom,
      to,
      subject,
      text: [heading, "", ...lines].join("\n"),
      html: buildEmailTemplate(heading, lines),
    });
    return { sent: true, status: "sent" };
  } catch {
    return { sent: false, status: "failed" };
  }
};

const getEmailServiceStatus = () => ({
  configured: isEmailConfigured,
  status: isEmailConfigured ? "configured" : "not_configured",
});

export { sendEmail, isEmailConfigured, getEmailServiceStatus };
