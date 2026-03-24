<#import "template.ftl" as layout>

<@layout.registrationLayout displayMessage=false ; section>

  <#if section = "header">
    <h1 class="ep-page-title">${msg("pageExpiredTitle")}</h1>
    <p class="ep-page-subtitle">${msg("pageExpiredSubtitle")}</p>

  <#elseif section = "form">

    <div class="ep-state-page">

      <div class="ep-state-icon ep-state-icon--warning">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="10"/>
          <polyline points="12 6 12 12 16 14"/>
        </svg>
      </div>

      <p class="ep-state-body">
        ${msg("pageExpiredMsg1")}
        <a href="${url.loginRestartFlowUrl}" class="ep-link">${msg("doClickHere")}</a>
        ${msg("pageExpiredMsg2")}
        <a href="${url.loginAction}" class="ep-link">${msg("doClickHere")}</a>.
      </p>

    </div>

  </#if>

</@layout.registrationLayout>
