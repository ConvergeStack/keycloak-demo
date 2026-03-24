<#import "template.ftl" as layout>

<#-- Show the register link in the info section below the form -->
<#assign showInfo = realm.password && realm.registrationAllowed && !registrationDisabled??>

<@layout.registrationLayout
    displayMessage=!messagesPerField.existsError("username","password")
    displayInfo=showInfo
; section>

  <#if section = "header">
    <h1 class="ep-page-title">${msg("loginAccountTitle")}</h1>
    <p class="ep-page-subtitle">${msg("loginSubtitle")}</p>

  <#elseif section = "form">

    <form id="kc-form-login" action="${url.loginAction}" method="post" novalidate>

      <#-- Hidden credential ID required by Keycloak's auth flow -->
      <input type="hidden" name="credentialId"
             <#if auth.selectedCredential?has_content>value="${auth.selectedCredential}"</#if>/>

      <#-- ── Username / Email ─────────────────────────────────── -->
      <#if !usernameHidden??>
        <#assign usernameLabel>
          <#if !realm.loginWithEmailAllowed>
            ${msg("username")}
          <#elseif !realm.registrationEmailAsUsername>
            ${msg("usernameOrEmail")}
          <#else>
            ${msg("email")}
          </#if>
        </#assign>

        <div class="ep-field">
          <label for="username" class="ep-label">${usernameLabel?trim}</label>
          <input
            id="username"
            name="username"
            type="text"
            tabindex="1"
            class="ep-input <#if messagesPerField.existsError('username','password')>is-error</#if>"
            value="${(login.username!'')}"
            autofocus
            autocomplete="username"
            autocapitalize="off"
            spellcheck="false"
            placeholder="${usernameLabel?trim}"
            aria-describedby="<#if messagesPerField.existsError('username','password')>username-error</#if>"
          />
          <#if messagesPerField.existsError('username','password')>
            <span id="username-error" class="ep-field-error" aria-live="polite">
              ${kcSanitize(messagesPerField.getFirstError('username','password'))?no_esc}
            </span>
          </#if>
        </div>
      </#if>

      <#-- ── Password ───────────────────────────────────────────── -->
      <#if realm.password>
        <div class="ep-field">
          <label for="password" class="ep-label">${msg("password")}</label>
          <div class="ep-password-wrap">
            <input
              id="password"
              name="password"
              type="password"
              tabindex="2"
              class="ep-input <#if messagesPerField.existsError('username','password')>is-error</#if>"
              autocomplete="current-password"
              placeholder="${msg('password')}"
              aria-describedby="<#if messagesPerField.existsError('username','password')>password-error</#if>"
            />
            <button type="button"
                    class="ep-pw-toggle"
                    data-target="password"
                    tabindex="-1"
                    aria-label="Show password">
              <#-- Eye open (shown when field is password) -->
              <svg class="pw-show" width="16" height="16" viewBox="0 0 24 24" fill="none"
                   stroke="currentColor" stroke-width="2" stroke-linecap="round"
                   stroke-linejoin="round" aria-hidden="true">
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                <circle cx="12" cy="12" r="3"/>
              </svg>
              <#-- Eye crossed (shown when field is text) -->
              <svg class="pw-hide" width="16" height="16" viewBox="0 0 24 24" fill="none"
                   stroke="currentColor" stroke-width="2" stroke-linecap="round"
                   stroke-linejoin="round" aria-hidden="true" style="display:none">
                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
                <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
                <path d="m1 1 22 22"/>
              </svg>
            </button>
          </div>
          <#if messagesPerField.existsError('username','password')>
            <span id="password-error" class="ep-field-error" aria-live="polite">
              ${kcSanitize(messagesPerField.getFirstError('username','password'))?no_esc}
            </span>
          </#if>
        </div>
      </#if>

      <#-- ── Remember Me + Forgot Password ─────────────────────── -->
      <#if realm.rememberMe || realm.resetPasswordAllowed>
        <div class="ep-checkbox-row">
          <#if realm.rememberMe && !usernameHidden??>
            <label class="ep-checkbox-label">
              <input type="checkbox" name="rememberMe" class="ep-checkbox" tabindex="3"
                     <#if login.rememberMe??>checked</#if>>
              ${msg("rememberMe")}
            </label>
          <#else>
            <span></span>
          </#if>

          <#if realm.resetPasswordAllowed>
            <a href="${url.loginResetCredentialsUrl}" class="ep-link" tabindex="5">
              ${msg("doForgotPassword")}
            </a>
          </#if>
        </div>
      </#if>

      <#-- ── Submit ─────────────────────────────────────────────── -->
      <button type="submit" class="ep-btn ep-btn--primary" tabindex="4" name="login">
        ${msg("doLogIn")}
      </button>

    </form>

    <#-- ── Social / Identity Providers ─────────────────────────── -->
    <#if realm.password && social.providers??>
      <div class="ep-divider">${msg("identity-provider-login-label")}</div>
      <div class="ep-social-list">
        <#list social.providers as p>
          <a href="${p.loginUrl}" class="ep-social-btn" id="social-${p.alias}">
            <#if p.iconClasses?has_content>
              <i class="${p.iconClasses}" aria-hidden="true"></i>
            </#if>
            ${msg("identity-provider-login-link", p.displayName!'')}
          </a>
        </#list>
      </div>
    </#if>

  <#elseif section = "info">
    ${msg("noAccount")}
    <a href="${url.registrationUrl}" class="ep-link" tabindex="6">${msg("doRegister")}</a>

  </#if>

</@layout.registrationLayout>
