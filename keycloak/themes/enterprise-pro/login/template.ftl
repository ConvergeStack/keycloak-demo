<#macro registrationLayout bodyClass="" displayInfo=false displayMessage=true displayRequiredFields=false showAnotherWayIfPresent=true>
<!DOCTYPE html>
<html lang="${locale!}" class="ep-html">
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8"/>
  <meta name="robots" content="noindex, nofollow">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">

  <title>${msg("loginTitle",(realm.displayName!''))}</title>

  <link rel="icon" href="${url.resourcesPath}/img/favicon.svg" type="image/svg+xml"/>

  <#-- Load only our custom stylesheet; no PatternFly bleed-through -->
  <#if properties.styles?has_content>
    <#list properties.styles?split(' ') as style>
      <link rel="stylesheet" href="${url.resourcesPath}/${style}"/>
    </#list>
  </#if>

  <#-- Inter from Google Fonts — loaded after our CSS so it doesn't block render -->
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
</head>
<body class="${bodyClass}">

<div class="ep-layout">

  <!-- ═══════════════════════════════════════════════════════
       Brand Panel — fixed left sidebar with identity mark
       ═══════════════════════════════════════════════════════ -->
  <aside class="ep-brand" aria-hidden="true">
    <div class="ep-brand__inner">

      <!-- Logomark -->
      <svg class="ep-brand__mark" viewBox="0 0 44 44" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect width="44" height="44" rx="11" fill="white" fill-opacity="0.10"/>
        <path d="M22 9L35 15.5V28.5L22 35L9 28.5V15.5L22 9Z" fill="white" fill-opacity="0.85"/>
        <path d="M22 16L29 19.5V26.5L22 30L15 26.5V19.5L22 16Z" fill="#0F172A"/>
      </svg>

      <div>
        <p class="ep-brand__name">${realm.displayName!'Enterprise Portal'}</p>
        <p class="ep-brand__tagline">Secure Identity Platform</p>
      </div>

      <!-- Feature list — only visible on wider screens -->
      <div class="ep-brand__features">
        <div class="ep-brand__feature">
          <span class="ep-brand__feature-icon">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
            </svg>
          </span>
          <span>Enterprise-grade security</span>
        </div>
        <div class="ep-brand__feature">
          <span class="ep-brand__feature-icon">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
              <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
            </svg>
          </span>
          <span>Multi-factor authentication</span>
        </div>
        <div class="ep-brand__feature">
          <span class="ep-brand__feature-icon">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
              <polyline points="22 4 12 14.01 9 11.01"/>
            </svg>
          </span>
          <span>HIPAA & SOC 2 compliant</span>
        </div>
      </div>

    </div>

    <div class="ep-brand__footer">
      <p>&copy; ${.now?string("yyyy")} ${realm.displayName!'Your Organization'}. All rights reserved.</p>
    </div>
  </aside>

  <!-- ═══════════════════════════════════════════════════════
       Form Panel — scrollable right content area
       ═══════════════════════════════════════════════════════ -->
  <main class="ep-form-panel" role="main">
    <div class="ep-form-container">

      <!-- Page heading — provided by each individual page template -->
      <div class="ep-form-header">
        <#nested "header">
      </div>

      <!-- Global alert banner (session errors, info notices, etc.) -->
      <#if displayMessage && message?has_content && (message.type != 'warning' || !isAppInitiatedAction??)>
        <div class="ep-alert ep-alert--${message.type}" role="alert" aria-live="polite">
          <span class="ep-alert__icon">
            <#if message.type = 'success'>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>
            <#elseif message.type = 'error'>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>
            <#elseif message.type = 'warning'>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
            <#else>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
            </#if>
          </span>
          <span class="ep-alert__text">${kcSanitize(message.summary)?no_esc}</span>
        </div>
      </#if>

      <!-- Main form content -->
      <div class="ep-form-body">
        <#nested "form">
      </div>

      <!-- Optional info section (e.g. "No account? Register") -->
      <#if displayInfo>
        <div class="ep-form-info">
          <#nested "info">
        </div>
      </#if>

      <!-- Try another authentication method link -->
      <#if showAnotherWayIfPresent && auth?has_content && auth.showTryAnotherWayLink()>
        <div class="ep-another-way">
          <form action="${url.loginAction}" method="post">
            <input type="hidden" name="tryAnotherWay" value="on"/>
            <button type="submit" class="ep-link-btn">${msg("doTryAnotherWay")}</button>
          </form>
        </div>
      </#if>

    </div>
  </main>

</div>

<#-- Password-visibility toggle — shared across all pages that use password inputs -->
<script>
  (function () {
    "use strict";

    function togglePassword(inputId, btn) {
      var input = document.getElementById(inputId);
      if (!input) return;

      var isHidden = input.type === "password";
      input.type = isHidden ? "text" : "password";

      var showIcon = btn.querySelector(".pw-show");
      var hideIcon = btn.querySelector(".pw-hide");
      if (showIcon) showIcon.style.display = isHidden ? "none"  : "";
      if (hideIcon) hideIcon.style.display = isHidden ? ""      : "none";

      btn.setAttribute("aria-label", isHidden ? "Hide password" : "Show password");
    }

    // Delegate click from any .ep-pw-toggle button inside the document
    document.addEventListener("click", function (e) {
      var btn = e.target.closest(".ep-pw-toggle");
      if (!btn) return;
      var inputId = btn.getAttribute("data-target");
      if (inputId) togglePassword(inputId, btn);
    });
  }());
</script>

</body>
</html>
</#macro>
