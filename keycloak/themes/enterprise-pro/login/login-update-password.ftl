<#import "template.ftl" as layout>

<@layout.registrationLayout displayMessage=!messagesPerField.existsError("password","password-confirm") ; section>

  <#if section = "header">
    <h1 class="ep-page-title">${msg("updatePasswordTitle")}</h1>
    <p class="ep-page-subtitle">${msg("updatePasswordSubtitle")}</p>

  <#elseif section = "form">

    <form id="kc-passwd-update-form" action="${url.loginAction}" method="post" novalidate>

      <#-- Hidden fields required by Keycloak's credential update flow -->
      <input type="text"    name="username"  value="${username}"         autocomplete="username"     readonly style="display:none"/>
      <input type="password" name="password" value=""                   autocomplete="current-password" style="display:none"/>

      <#-- ── New Password ─────────────────────────────────────────── -->
      <div class="ep-field">
        <label for="password-new" class="ep-label">
          ${msg("passwordNew")} <span class="ep-required" aria-hidden="true">*</span>
        </label>
        <div class="ep-password-wrap">
          <input
            id="password-new"
            name="password-new"
            type="password"
            class="ep-input <#if messagesPerField.existsError('password','password-confirm')>is-error</#if>"
            autocomplete="new-password"
            autofocus
            placeholder="${msg('passwordNew')}"
          />
          <button type="button" class="ep-pw-toggle" data-target="password-new"
                  tabindex="-1" aria-label="Show new password">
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

      <#-- ── Confirm New Password ─────────────────────────────────── -->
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

      <#if isAppInitiatedAction??>
        <div style="display:flex; gap:10px; margin-top:4px;">
          <button type="submit" class="ep-btn ep-btn--primary" style="flex:1" name="login">
            ${msg("doSubmit")}
          </button>
          <button type="submit" class="ep-btn ep-btn--secondary" style="flex:1" name="cancel-aia" value="true">
            ${msg("doCancel")}
          </button>
        </div>
      <#else>
        <button type="submit" class="ep-btn ep-btn--primary" name="login">
          ${msg("doSubmit")}
        </button>
      </#if>

    </form>

  </#if>

</@layout.registrationLayout>
