import assert from "node:assert/strict";
import test from "node:test";
import { sendSermonEmail } from "./email.js";

function configureResend(t, apiKey = "re_test_key") {
  const names = [
    "EMAIL_PROVIDER",
    "RESEND_API_KEY",
    "EMAIL_FROM",
    "SMTP_USER",
  ];
  const previous = new Map(names.map((name) => [name, process.env[name]]));
  const originalFetch = globalThis.fetch;

  process.env.EMAIL_PROVIDER = "resend";
  process.env.RESEND_API_KEY = apiKey;
  process.env.EMAIL_FROM = "Christ In-you <sermons@example.org>";
  delete process.env.SMTP_USER;

  t.after(() => {
    for (const [name, value] of previous) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    globalThis.fetch = originalFetch;
  });
}

const sermon = {
  name: "Subscriber",
  email: "subscriber@example.org",
  sermon: {
    title: "Sunday message",
    url: "https://example.org/sermon",
  },
};

test("sends sermon mail through the Resend HTTPS API", async (t) => {
  configureResend(t);
  globalThis.fetch = async (url, options) => {
    assert.equal(url, "https://api.resend.com/emails");
    assert.equal(options.method, "POST");
    assert.equal(options.headers.Authorization, "Bearer re_test_key");
    const message = JSON.parse(options.body);
    assert.equal(message.to, sermon.email);
    assert.equal(message.from, '"Christ In-you Christian Centre" <sermons@example.org>');
    assert.equal(message.subject, "New sermon: Sunday message");
    assert.match(message.html, /Sunday message/);
    return new Response(JSON.stringify({ id: "email-id" }), { status: 200 });
  };

  await sendSermonEmail(sermon);
});

test("reports Resend API rejection status", async (t) => {
  configureResend(t);
  globalThis.fetch = async () =>
    new Response(JSON.stringify({ message: "Invalid API key" }), {
      status: 401,
    });

  await assert.rejects(sendSermonEmail(sermon), (error) => {
    assert.equal(error.code, "ERESEND");
    assert.equal(error.responseCode, 401);
    return true;
  });
});

test("requires a Resend API key when Resend is selected", async (t) => {
  configureResend(t, "");
  delete process.env.RESEND_API_KEY;

  await assert.rejects(sendSermonEmail(sermon), (error) => {
    assert.equal(error.code, "ERESENDCONFIG");
    assert.match(error.message, /RESEND_API_KEY/);
    return true;
  });
});
