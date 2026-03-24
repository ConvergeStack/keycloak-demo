<#import "template.ftl" as layout>

<@layout.registrationLayout displayMessage=false displayInfo=true ; section>

  <#if section = "header">
    <h1 class="ep-page-title">${msg("emailVerifyTitle")}</h1>
    <p class="ep-page-subtitle">${msg("verifyEmailSubtitle")}</p>

  <#elseif section = "form">

    <div class="ep-state-page">

      <div class="ep-state-icon ep-state-icon--info">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/>
          <polyline points="22,6 12,13 2,6"/>
        </svg>
      </div>

      <p class="ep-state-body">
        ${msg("emailVerifyInstruction1", user.email!'')}
      </p>

      <div class="ep-info-box" style="text-align:left; width:100%;">
        <p>${msg("emailVerifyInstruction2")}</p>
        <p style="margin-top:10px;">
          <a href="${url.loginAction}" class="ep-link">${msg("doClickHere")}</a>
          ${msg("emailVerifyInstruction3")}
        </p>
      </div>

    </div>

  <#elseif section = "info">
    <a href="${url.loginUrl}" class="ep-link">&larr;&nbsp;${msg("backToLogin")}</a>

  </#if>

</@layout.registrationLayout>
