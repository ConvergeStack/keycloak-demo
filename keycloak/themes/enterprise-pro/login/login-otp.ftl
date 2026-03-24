<#import "template.ftl" as layout>

<@layout.registrationLayout displayMessage=!messagesPerField.existsError("totp") ; section>

  <#if section = "header">
    <h1 class="ep-page-title">${msg("doLogIn")}</h1>
    <p class="ep-page-subtitle">${msg("otpSubtitle")}</p>

  <#elseif section = "form">

    <form id="kc-otp-login-form" action="${url.loginAction}" method="post" novalidate>

      <#-- ── Device selector (shown when the user has multiple OTP devices) ── -->
      <#if otpLogin.userOtpCredentials?size gt 1>
        <div class="ep-field">
          <label class="ep-label">${msg("loginOtpOneTime")}</label>
          <div class="ep-credential-list" role="radiogroup" aria-label="${msg('loginOtpOneTime')}">
            <#list otpLogin.userOtpCredentials as credential>
              <label class="ep-credential-option">
                <input
                  type="radio"
                  name="selectedCredentialId"
                  value="${credential.id}"
                  <#if credential.id = otpLogin.selectedCredentialId>checked</#if>
                />
                <span class="ep-credential-name">${credential.userLabel}</span>
              </label>
            </#list>
          </div>
        </div>
      <#else>
        <#-- Single device — pass its ID silently -->
        <#if otpLogin.userOtpCredentials?size = 1>
          <input type="hidden" name="selectedCredentialId"
                 value="${otpLogin.userOtpCredentials[0].id}"/>
        </#if>
      </#if>

      <#-- ── OTP Code ────────────────────────────────────────────── -->
      <div class="ep-field">
        <label for="otp" class="ep-label">${msg("loginOtpOneTime")}</label>
        <p class="ep-otp-hint">
          Open your authenticator app and enter the 6-digit code shown for this account.
        </p>
        <input
          id="otp"
          name="otp"
          type="text"
          inputmode="numeric"
          pattern="[0-9]*"
          maxlength="8"
          autocomplete="one-time-code"
          class="ep-input ep-otp-input <#if messagesPerField.existsError('totp')>is-error</#if>"
          placeholder="000000"
          autofocus
          aria-describedby="<#if messagesPerField.existsError('totp')>otp-error</#if>"
        />
        <#if messagesPerField.existsError('totp')>
          <span id="otp-error" class="ep-field-error" aria-live="polite">
            ${kcSanitize(messagesPerField.get('totp'))?no_esc}
          </span>
        </#if>
      </div>

      <button type="submit" class="ep-btn ep-btn--primary">
        ${msg("doLogIn")}
      </button>

    </form>

  </#if>

</@layout.registrationLayout>
