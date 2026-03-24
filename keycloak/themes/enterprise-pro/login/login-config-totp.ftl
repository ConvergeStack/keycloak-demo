<#import "template.ftl" as layout>

<@layout.registrationLayout ; section>

  <#if section = "header">
    <h1 class="ep-page-title">${msg("loginTotpTitle")}</h1>
    <p class="ep-page-subtitle">${msg("configTotpSubtitle")}</p>

  <#elseif section = "form">

    <form id="kc-totp-settings-form" action="${url.loginAction}" method="post" novalidate>

      <div class="ep-totp-steps">

        <!-- Step 1 — Install an authenticator app -->
        <div class="ep-totp-step">
          <span class="ep-totp-step-num" aria-hidden="true">1</span>
          <div class="ep-totp-step-body">
            <strong>${msg("loginTotpStep1")}</strong>
            <ul style="margin-top:6px; margin-left:16px; color: var(--ep-text-secondary); font-size:13px;">
              <#list totp.supportedApplications as app>
                <li>${app}</li>
              </#list>
            </ul>
          </div>
        </div>

        <!-- Step 2 — Scan the QR code or enter the key manually -->
        <div class="ep-totp-step">
          <span class="ep-totp-step-num" aria-hidden="true">2</span>
          <div class="ep-totp-step-body">
            <strong>${msg("loginTotpStep2")}</strong>
            <div class="ep-totp-qr" style="margin-top:12px;">
              <img src="data:image/png;base64,${totp.totpSecretQrCode}"
                   alt="${msg('loginTotpScanBarcode')}"
                   width="150" height="150"/>
              <p style="font-size:12px; color: var(--ep-text-muted); margin-top:6px;">
                ${msg("loginTotpUnableToScan")}
              </p>
              <div class="ep-totp-secret">${totp.totpSecretEncoded}</div>
            </div>
          </div>
        </div>

        <!-- Step 3 — Verify the code from your app -->
        <div class="ep-totp-step">
          <span class="ep-totp-step-num" aria-hidden="true">3</span>
          <div class="ep-totp-step-body">
            <strong>${msg("loginTotpStep3")}</strong>
          </div>
        </div>

      </div>

      <#-- TOTP type and algorithm are fixed; pass them through hidden fields -->
      <input type="hidden" id="totp" name="totp" value=""/>
      <input type="hidden" id="totpSecret" name="totpSecret" value="${totp.totpSecret}"/>
      <#if mode??>
        <input type="hidden" id="mode" name="mode" value="${mode}"/>
      </#if>

      <#-- ── OTP Code entry ─────────────────────────────────────── -->
      <div class="ep-field">
        <label for="totp-code" class="ep-label">
          ${msg("authenticatorCode")} <span class="ep-required" aria-hidden="true">*</span>
        </label>
        <input
          id="totp-code"
          name="totp"
          type="text"
          inputmode="numeric"
          pattern="[0-9]*"
          maxlength="8"
          autocomplete="one-time-code"
          class="ep-input ep-otp-input <#if messagesPerField.existsError('totp')>is-error</#if>"
          placeholder="000000"
          autofocus
        />
        <#if messagesPerField.existsError('totp')>
          <span class="ep-field-error" aria-live="polite">
            ${kcSanitize(messagesPerField.get('totp'))?no_esc}
          </span>
        </#if>
      </div>

      <#-- ── Device label (optional friendly name) ─────────────── -->
      <div class="ep-field">
        <label for="userLabel" class="ep-label">${msg("loginTotpDeviceName")}</label>
        <input
          id="userLabel"
          name="userLabel"
          type="text"
          class="ep-input <#if messagesPerField.existsError('userLabel')>is-error</#if>"
          placeholder="${msg('loginTotpDeviceName')}"
          value="${(totp.otpCredential.userLabel!'')}"
        />
        <#if messagesPerField.existsError('userLabel')>
          <span class="ep-field-error" aria-live="polite">
            ${kcSanitize(messagesPerField.get('userLabel'))?no_esc}
          </span>
        </#if>
      </div>

      <#if isAppInitiatedAction??>
        <div style="display:flex; gap:10px;">
          <button type="submit" class="ep-btn ep-btn--primary" style="flex:1">
            ${msg("doSubmit")}
          </button>
          <button type="submit" class="ep-btn ep-btn--secondary" style="flex:1"
                  name="cancel-aia" value="true">
            ${msg("doCancel")}
          </button>
        </div>
      <#else>
        <button type="submit" class="ep-btn ep-btn--primary">
          ${msg("doSubmit")}
        </button>
      </#if>

    </form>

  </#if>

</@layout.registrationLayout>
