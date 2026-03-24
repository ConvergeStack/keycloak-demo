<#import "template.ftl" as layout>

<@layout.registrationLayout displayMessage=false ; section>

  <#if section = "header">
    <h1 class="ep-page-title">${msg("errorTitle")}</h1>
    <p class="ep-page-subtitle">We could not complete your request</p>

  <#elseif section = "form">

    <div class="ep-state-page">

      <div class="ep-state-icon ep-state-icon--error">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="10"/>
          <line x1="15" y1="9" x2="9" y2="15"/>
          <line x1="9" y1="9" x2="15" y2="15"/>
        </svg>
      </div>

      <p class="ep-state-body" role="alert">
        ${kcSanitize(message.summary)?no_esc}
      </p>

      <#if client?? && client.baseUrl?has_content && !skipLink??>
        <a href="${client.baseUrl}" class="ep-btn ep-btn--primary" style="width:auto; padding: 0 28px;">
          &larr;&nbsp;${msg("backToApplication")}
        </a>
      </#if>

    </div>

  </#if>

</@layout.registrationLayout>
