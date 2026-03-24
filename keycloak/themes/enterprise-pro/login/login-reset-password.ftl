<#import "template.ftl" as layout>

<@layout.registrationLayout displayInfo=true displayMessage=!messagesPerField.existsError("username") ; section>

  <#if section = "header">
    <h1 class="ep-page-title">${msg("emailForgotTitle")}</h1>
    <p class="ep-page-subtitle">${msg("resetPasswordSubtitle")}</p>

  <#elseif section = "form">

    <form id="kc-reset-password-form" action="${url.loginAction}" method="post" novalidate>

      <div class="ep-field">
        <label for="username" class="ep-label">
          <#if !realm.loginWithEmailAllowed>
            ${msg("username")}
          <#elseif !realm.registrationEmailAsUsername>
            ${msg("usernameOrEmail")}
          <#else>
            ${msg("email")}
          </#if>
        </label>

        <input
          id="username"
          name="username"
          type="text"
          class="ep-input <#if messagesPerField.existsError('username')>is-error</#if>"
          value="${(auth.attemptedUsername!'')}"
          autofocus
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

      <button type="submit" class="ep-btn ep-btn--primary">
        ${msg("doSubmit")}
      </button>

    </form>

  <#elseif section = "info">
    <a href="${url.loginUrl}" class="ep-link">
      &larr;&nbsp;${msg("backToLogin")}
    </a>

  </#if>

</@layout.registrationLayout>
