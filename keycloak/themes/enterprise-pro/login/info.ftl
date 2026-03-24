<#import "template.ftl" as layout>

<@layout.registrationLayout displayMessage=false ; section>

  <#if section = "header">
    <h1 class="ep-page-title">
      <#if requiredActions??>
        <#list requiredActions>
          <#items as reqActionItem>${msg("requiredAction.${reqActionItem}")}<#sep>, </#sep></#items>
        </#list>
      <#else>
        ${msg("infoTitle")}
      </#if>
    </h1>
    <p class="ep-page-subtitle">Your request has been processed</p>

  <#elseif section = "form">

    <div class="ep-state-page">

      <div class="ep-state-icon ep-state-icon--success">
        <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor"
             stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="20 6 9 17 4 12"/>
        </svg>
      </div>

      <p class="ep-state-body">
        ${kcSanitize(message.summary)?no_esc}
      </p>

      <#if requiredActions??>
        <p class="ep-state-body" style="font-size:13px; margin-top:-10px;">
          <#list requiredActions>
            <#items as reqActionItem>
              <strong>${msg("requiredAction.${reqActionItem}")}</strong><#sep>, </#sep>
            </#items>
          </#list>
        </p>
      </#if>

      <#if skipLink??>
        <#-- No link — the page will auto-redirect -->
      <#elseif pageRedirectUri?has_content>
        <a href="${pageRedirectUri}" class="ep-btn ep-btn--primary" style="width:auto; padding: 0 28px;">
          ${msg("backToApplication")}
        </a>
      <#elseif actionUri?has_content>
        <a href="${actionUri}" class="ep-btn ep-btn--primary" style="width:auto; padding: 0 28px;">
          ${msg("proceedWithAction")}
        </a>
      <#elseif client?? && client.baseUrl?has_content>
        <a href="${client.baseUrl}" class="ep-btn ep-btn--primary" style="width:auto; padding: 0 28px;">
          ${msg("backToApplication")}
        </a>
      </#if>

    </div>

  </#if>

</@layout.registrationLayout>
