'use strict';

const express = require('express');
const session = require('express-session');
const bodyParser = require('body-parser');
const saml2 = require('saml2-js');
const axios = require('axios');
const xml2js = require('xml2js');
const path = require('path');
const selfsigned = require('selfsigned');

const app = express();
const PORT = 3003;
const KEYCLOAK_BASE = 'http://localhost:8080/realms/enterprise-demo';

// ── Generate SP keypair at startup ────────────────────────────────────────────
const attrs = [{ name: 'commonName', value: 'localhost' }];
const pems = selfsigned.generate(attrs, { days: 365, keySize: 2048 });
const SP_PRIVATE_KEY = pems.private;
const SP_CERTIFICATE = pems.cert;

// ── Middleware ─────────────────────────────────────────────────────────────────
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(session({
  secret: 'keycloak-saml-poc-secret',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false, maxAge: 3600000 }
}));

// ── Fetch Keycloak SAML descriptor and extract signing cert ───────────────────
async function fetchIdpCertificate() {
  const descriptorUrl = `${KEYCLOAK_BASE}/protocol/saml/descriptor`;
  let lastError;
  // Retry up to 10 times with 5s delay (Keycloak may still be starting)
  for (let attempt = 1; attempt <= 10; attempt++) {
    try {
      console.log(`[SAML] Fetching IDP descriptor (attempt ${attempt})...`);
      const response = await axios.get(descriptorUrl, { timeout: 10000 });
      const parsed = await xml2js.parseStringPromise(response.data, { explicitArray: false });

      // Navigate the XML tree to find X509Certificate
      const entityDescriptor = parsed['md:EntityDescriptor'] || parsed['EntityDescriptor'];
      const idpDescriptor = entityDescriptor['md:IDPSSODescriptor'] || entityDescriptor['IDPSSODescriptor'];
      const keyDescriptors = idpDescriptor['md:KeyDescriptor'] || idpDescriptor['KeyDescriptor'];

      // keyDescriptors can be array or single object
      const keyDescArr = Array.isArray(keyDescriptors) ? keyDescriptors : [keyDescriptors];

      for (const kd of keyDescArr) {
        const use = kd['$'] && kd['$']['use'];
        if (!use || use === 'signing') {
          const keyInfo = kd['ds:KeyInfo'] || kd['KeyInfo'];
          const x509Data = keyInfo['ds:X509Data'] || keyInfo['X509Data'];
          const certValue = x509Data['ds:X509Certificate'] || x509Data['X509Certificate'];
          if (certValue) {
            const cleanCert = certValue.toString().replace(/\s/g, '');
            return `-----BEGIN CERTIFICATE-----\n${cleanCert.match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----`;
          }
        }
      }
      throw new Error('Could not find X509Certificate in SAML descriptor');
    } catch (err) {
      lastError = err;
      console.log(`[SAML] Attempt ${attempt} failed: ${err.message}. Retrying in 5s...`);
      await new Promise(resolve => setTimeout(resolve, 5000));
    }
  }
  throw lastError;
}

// ── Initialize SAML providers ─────────────────────────────────────────────────
let sp, idp;

async function initializeSaml() {
  const idpCert = await fetchIdpCertificate();
  console.log('[SAML] IDP certificate fetched successfully');

  sp = new saml2.ServiceProvider({
    entity_id: 'http://localhost:3003/saml',
    private_key: SP_PRIVATE_KEY,
    certificate: SP_CERTIFICATE,
    assert_endpoint: 'http://localhost:3003/saml/acs',
    sign_get_request: false,
    allow_unencrypted_assertion: true,
  });

  idp = new saml2.IdentityProvider({
    sso_login_url: `${KEYCLOAK_BASE}/protocol/saml`,
    sso_logout_url: `${KEYCLOAK_BASE}/protocol/saml`,
    certificates: [idpCert],
    allow_unencrypted_assertion: true,
  });

  console.log('[SAML] Service Provider and Identity Provider initialized');
}

// ── Routes ─────────────────────────────────────────────────────────────────────
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/profile', (req, res) => {
  res.sendFile(path.join(__dirname, 'profile.html'));
});

app.get('/setup', (req, res) => {
  res.sendFile(path.join(__dirname, 'setup.html'));
});

app.get('/saml/login', (req, res, next) => {
  if (!sp || !idp) {
    return res.status(503).json({ error: 'SAML not initialized yet. Please wait and retry.' });
  }
  sp.create_login_request_url(idp, {}, (err, loginUrl) => {
    if (err) {
      console.error('[SAML] Error creating login URL:', err);
      return next(err);
    }
    // Always redirect to absolute login URL
    res.redirect(loginUrl.startsWith('http') ? loginUrl : `http://localhost:3003${loginUrl}`);
  });
});

app.post('/saml/acs', (req, res, next) => {
  if (!sp || !idp) {
    return res.status(503).json({ error: 'SAML not initialized' });
  }
  sp.post_assert(idp, { request_body: req.body }, (err, samlResponse) => {
    if (err) {
      console.error('[SAML] ACS assertion error:', err);
      return res.redirect('http://localhost:3003/?saml=error&msg=' + encodeURIComponent(err.message));
    }

    // Store user attributes in session
    req.session.user = {
      nameId: samlResponse.user.name_id,
      sessionIndex: samlResponse.user.session_index,
      attributes: samlResponse.user.attributes || {},
    };

    // Redirect to absolute URL after successful SAML login
    res.redirect('http://localhost:3003/?saml=success');
  });
});

app.get('/saml/userinfo', (req, res) => {
  if (!req.session.user) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  res.json(req.session.user);
});

app.get('/saml/logout', (req, res) => {
  req.session.destroy();
  res.json({ ok: true });
});

// ── Health check ───────────────────────────────────────────────────────────────
app.get('/health', (req, res) => {
  res.json({ status: 'ok', samlReady: !!(sp && idp) });
});

// ── Error handler ──────────────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: err.message });
});

// ── Start server ───────────────────────────────────────────────────────────────
app.listen(PORT, async () => {
  console.log(`[App3 SAML] Server listening on port ${PORT}`);
  try {
    await initializeSaml();
  } catch (err) {
    console.error('[SAML] Failed to initialize SAML providers:', err.message);
    console.error('[SAML] Server is running but SAML will not work until Keycloak is available');
  }
});
