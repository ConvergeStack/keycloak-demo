<#import "template.ftl" as layout>

<@layout.registrationLayout displayInfo=true ; section>

  <#if section = "header">
    <h1 class="ep-page-title">${msg("registerTitle")}</h1>
    <p class="ep-page-subtitle">${msg("registerSubtitle")}</p>

  <#elseif section = "form">

    <form id="kc-register-form" action="${url.registrationAction}" method="post" novalidate>

      <#-- ── First Name ──────────────────────────────────────────── -->
      <div class="ep-field">
        <label for="firstName" class="ep-label">
          ${msg("firstName")} <span class="ep-required" aria-hidden="true">*</span>
        </label>
        <input
          id="firstName"
          name="firstName"
          type="text"
          class="ep-input <#if messagesPerField.existsError('firstName')>is-error</#if>"
          value="${(register.formData.firstName!'')}"
          autocomplete="given-name"
          autofocus
        />
        <#if messagesPerField.existsError('firstName')>
          <span class="ep-field-error" aria-live="polite">
            ${kcSanitize(messagesPerField.get('firstName'))?no_esc}
          </span>
        </#if>
      </div>

      <#-- ── Last Name ───────────────────────────────────────────── -->
      <div class="ep-field">
        <label for="lastName" class="ep-label">
          ${msg("lastName")} <span class="ep-required" aria-hidden="true">*</span>
        </label>
        <input
          id="lastName"
          name="lastName"
          type="text"
          class="ep-input <#if messagesPerField.existsError('lastName')>is-error</#if>"
          value="${(register.formData.lastName!'')}"
          autocomplete="family-name"
        />
        <#if messagesPerField.existsError('lastName')>
          <span class="ep-field-error" aria-live="polite">
            ${kcSanitize(messagesPerField.get('lastName'))?no_esc}
          </span>
        </#if>
      </div>

      <#-- ── Email ────────────────────────────────────────────────── -->
      <div class="ep-field">
        <label for="email" class="ep-label">
          ${msg("email")} <span class="ep-required" aria-hidden="true">*</span>
        </label>
        <input
          id="email"
          name="email"
          type="email"
          class="ep-input <#if messagesPerField.existsError('email')>is-error</#if>"
          value="${(register.formData.email!'')}"
          autocomplete="email"
        />
        <#if messagesPerField.existsError('email')>
          <span class="ep-field-error" aria-live="polite">
            ${kcSanitize(messagesPerField.get('email'))?no_esc}
          </span>
        </#if>
      </div>

      <#-- ── Username (only when email is NOT the username) ────────── -->
      <#if !realm.registrationEmailAsUsername>
        <div class="ep-field">
          <label for="username" class="ep-label">
            ${msg("username")} <span class="ep-required" aria-hidden="true">*</span>
          </label>
          <input
            id="username"
            name="username"
            type="text"
            class="ep-input <#if messagesPerField.existsError('username')>is-error</#if>"
            value="${(register.formData.username!'')}"
            autocomplete="username"
            autocapitalize="off"
            spellcheck="false"
          />
          <#if messagesPerField.existsError('username')>
            <span class="ep-field-error" aria-live="polite">
              ${kcSanitize(messagesPerField.get('username'))?no_esc}
            </span>
          </#if>
        </div>
      </#if>

      <#-- ── Password ─────────────────────────────────────────────── -->
      <#if passwordRequired?? && passwordRequired>
        <div class="ep-field">
          <label for="password" class="ep-label">
            ${msg("password")} <span class="ep-required" aria-hidden="true">*</span>
          </label>
          <div class="ep-password-wrap">
            <input
              id="password"
              name="password"
              type="password"
              class="ep-input <#if messagesPerField.existsError('password','password-confirm')>is-error</#if>"
              autocomplete="new-password"
              placeholder="${msg('password')}"
            />
            <button type="button" class="ep-pw-toggle" data-target="password"
                    tabindex="-1" aria-label="Show password">
              <svg class="pw-show" width="16" height="16" viewBox="0 0 24 24" fill="none"
                   stroke="currentColor" stroke-width="2" stroke-linecap="round"
                   stroke-linejoin="round" aria-hidden="true">
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                <circle cx="12" cy="12" r="3"/>
              </svg>
              <svg class="pw-hide" width="16" height="16" viewBox="0 0 24 24" fill="none"
                   stroke="currentColor" stroke-width="2" stroke-linecap="round"
                   stroke-linejoin="round" aria-hidden="true" style="display:none">
                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
                <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
                <path d="m1 1 22 22"/>
              </svg>
            </button>
          </div>
          <#if messagesPerField.existsError('password')>
            <span class="ep-field-error" aria-live="polite">
              ${kcSanitize(messagesPerField.get('password'))?no_esc}
            </span>
          </#if>
        </div>

        <div class="ep-field">
          <label for="password-confirm" class="ep-label">
            ${msg("passwordConfirm")} <span class="ep-required" aria-hidden="true">*</span>
          </label>
          <div class="ep-password-wrap">
            <input
              id="password-confirm"
              name="password-confirm"
              type="password"
              class="ep-input <#if messagesPerField.existsError('password-confirm')>is-error</#if>"
              autocomplete="new-password"
              placeholder="${msg('passwordConfirm')}"
            />
            <button type="button" class="ep-pw-toggle" data-target="password-confirm"
                    tabindex="-1" aria-label="Show password confirmation">
              <svg class="pw-show" width="16" height="16" viewBox="0 0 24 24" fill="none"
                   stroke="currentColor" stroke-width="2" stroke-linecap="round"
                   stroke-linejoin="round" aria-hidden="true">
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                <circle cx="12" cy="12" r="3"/>
              </svg>
              <svg class="pw-hide" width="16" height="16" viewBox="0 0 24 24" fill="none"
                   stroke="currentColor" stroke-width="2" stroke-linecap="round"
                   stroke-linejoin="round" aria-hidden="true" style="display:none">
                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
                <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
                <path d="m1 1 22 22"/>
              </svg>
            </button>
          </div>
          <#if messagesPerField.existsError('password-confirm')>
            <span class="ep-field-error" aria-live="polite">
              ${kcSanitize(messagesPerField.get('password-confirm'))?no_esc}
            </span>
          </#if>
        </div>
      </#if>

      <#-- ── reCAPTCHA (only rendered when the realm requires it) ── -->
      <#if recaptchaRequired??>
        <div class="ep-field" style="margin-bottom:20px;">
          <div class="g-recaptcha" data-size="normal" data-sitekey="${recaptchaSiteKey}"></div>
        </div>
        <script src="https://www.google.com/recaptcha/api.js" async defer></script>
      </#if>

      <button type="submit" class="ep-btn ep-btn--primary">
        ${msg("doRegister")}
      </button>

    </form>

  <#elseif section = "info">
    ${msg("haveAnAccount")}
    <a href="${url.loginUrl}" class="ep-link">${msg("doLogIn")}</a>

  </#if>

</@layout.registrationLayout>
