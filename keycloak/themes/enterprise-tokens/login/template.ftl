<#-- =============================================================================
     enterprise-tokens / login / template.ftl

     SOURCE:  Copied verbatim from Keycloak 26 official "keycloak" login theme.
              File: themes/src/main/resources/theme/keycloak/login/template.ftl

     CHANGE:  ONE addition marked with the banner below:
                ╔══════════════════════════════════════════════╗
                ║  ENTERPRISE-TOKENS INJECTION — see below     ║
                ╚══════════════════════════════════════════════╝
              Everything else in this file is unchanged KC source.

     WHY THIS FILE EXISTS:
              Keycloak's theme system does not provide a hook to append CSS
              after the parent theme's stylesheets load. The only reliable way
              to inject a CSS file after all parent styles (so our custom
              properties cascade correctly) is to override template.ftl and add
              the two <link> tags ourselves.

     UPGRADE INSTRUCTIONS (when Keycloak upgrades):
              1. Get the new template.ftl from the upstream keycloak repo:
                 themes/src/main/resources/theme/keycloak/login/template.ftl
              2. Diff it against this file.
              3. Re-apply the two <link> tags from the ENTERPRISE-TOKENS
                 INJECTION block below into the new file.
              4. That is the only change needed. No other modifications.
     ============================================================================= -->

<#macro registrationLayout bodyClass="" displayInfo=false displayMessage=true displayRequiredFields=false showAnotherWayIfPresent=true>
<!DOCTYPE html>
<html class="${properties.kcHtmlClass!}">

<head>
    <meta charset="utf-8">
    <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
    <meta name="robots" content="noindex, nofollow">

    <#if properties.meta?has_content>
        <#list properties.meta?split(' ') as meta>
            <meta name="${meta?split('==')[0]}" content="${meta?split('==')[1]}"/>
        </#list>
    </#if>

    <title>${msg("loginTitle",(realm.displayName!''))}</title>
    <link rel="icon" href="${url.resourcesPath}/img/favicon.ico" />

    <#-- Load PatternFly + Keycloak base stylesheets (inherited from parent theme) -->
    <#if properties.stylesCommon?has_content>
        <#list properties.stylesCommon?split(' ') as style>
            <link href="${url.resourcesCommonPath}/${style}" rel="stylesheet" />
        </#list>
    </#if>
    <#if properties.styles?has_content>
        <#list properties.styles?split(' ') as style>
            <link href="${url.resourcesPath}/${style}" rel="stylesheet" />
        </#list>
    </#if>

    <#-- ╔══════════════════════════════════════════════════════════════════════
         ║  ENTERPRISE-TOKENS INJECTION
         ║
         ║  These two <link> tags are the ONLY difference from KC's original.
         ║  They load after all PatternFly / Keycloak CSS so our CSS custom
         ║  properties correctly override the upstream variables.
         ║
         ║  tokens-base.css   — Full set of --kcep-* tokens with defaults,
         ║                       plus the --pf-global--* mapping block.
         ║                       Lives in enterprise-tokens theme resources.
         ║                       Keycloak resolves it from enterprise-tokens
         ║                       when no child theme overrides it.
         ║
         ║  tokens-override.css — Empty placeholder in enterprise-tokens.
         ║                       Child (client brand) themes replace this file
         ║                       with their own overrides. ${url.resourcesPath}
         ║                       always resolves to the ACTIVE theme's resources,
         ║                       so the correct client file is picked up
         ║                       automatically — no further config needed.
         ╚══════════════════════════════════════════════════════════════════════ -->
    <link rel="stylesheet" href="${url.resourcesPath}/css/tokens-base.css" />
    <link rel="stylesheet" href="${url.resourcesPath}/css/tokens-override.css" />
    <#-- ╚══ END ENTERPRISE-TOKENS INJECTION ═════════════════════════════════ -->

    <#if properties.scripts?has_content>
        <#list properties.scripts?split(' ') as script>
            <script src="${url.resourcesPath}/${script}" type="text/javascript"></script>
        </#list>
    </#if>
    <#if scripts??>
        <#list scripts as script>
            <script src="${script}" type="text/javascript"></script>
        </#list>
    </#if>
</head>

<body class="${properties.kcBodyClass!}">
<div class="${properties.kcLoginClass!}">
    <div class="${properties.kcLoginContainerClass!}">

        <#-- ── Realm header / logo ───────────────────────────────────────── -->
        <header class="${properties.kcLoginHeaderClass!}">
            <#if realm.internationalizationEnabled && locale.supported?size gt 1>
                <div class="${properties.kcLocaleMainClass!}" id="kc-locale">
                    <div id="kc-locale-wrapper" class="${properties.kcLocaleWrapperClass!}">
                        <div id="kc-locale-dropdown" class="${properties.kcLocaleDropDownClass!}">
                            <a href="#" id="kc-current-locale-link">${locale.current}</a>
                            <ul class="${properties.kcLocaleListClass!}">
                                <#list locale.supported as l>
                                    <li class="${properties.kcLocaleListItemClass!}">
                                        <a class="${properties.kcLocaleItemClass!}" href="${l.url}">${l.label}</a>
                                    </li>
                                </#list>
                            </ul>
                        </div>
                    </div>
                </div>
            </#if>
            <div class="${properties.kcLogoClass!}">
                <div class="${properties.kcLogoWrapperClass!}">
                    <#if realm.displayNameHtml??>
                        ${realm.displayNameHtml?no_esc}
                    </#if>
                </div>
            </div>
        </header>

        <#-- ── Main login card ───────────────────────────────────────────── -->
        <div class="${properties.kcLoginMainClass!}">
            <div class="${properties.kcLoginMainContainerClass!}">

                <#-- Page title -->
                <div class="${properties.kcLoginMainHeaderClass!}">
                    <#if displayRequiredFields>
                        <div class="${properties.kcContentWrapperClass!}">
                            <div class="${properties.kcLabelWrapperClass!} subtitle">
                                <span class="subtitle">
                                    <span class="required">*</span> ${msg("requiredFields")}
                                </span>
                            </div>
                            <div class="col-md-10">
                                <h1 id="kc-page-title"><#nested "header"></h1>
                            </div>
                        </div>
                    <#else>
                        <h1 id="kc-page-title"><#nested "header"></h1>
                    </#if>
                </div>

                <div id="kc-content">
                    <div id="kc-content-wrapper">

                        <#-- Alert / message banner -->
                        <#if displayMessage && message?has_content && (message.type != 'warning' || !isAppInitiatedAction??)>
                            <div class="${properties.kcAlertClass!} pf-m-${message.type?replace('error','danger')}"
                                 role="alert">
                                <div class="pf-c-alert__icon">
                                    <#if message.type = 'success'>
                                        <span class="${properties.kcFeedbackSuccessIcon!}"></span>
                                    </#if>
                                    <#if message.type = 'warning'>
                                        <span class="${properties.kcFeedbackWarningIcon!}"></span>
                                    </#if>
                                    <#if message.type = 'error'>
                                        <span class="${properties.kcFeedbackErrorIcon!}"></span>
                                    </#if>
                                    <#if message.type = 'info'>
                                        <span class="${properties.kcFeedbackInfoIcon!}"></span>
                                    </#if>
                                </div>
                                <h4 class="pf-c-alert__title">
                                    <#if message.type = 'success'>
                                        <span class="pf-screen-reader">${msg("successMessageTitle")}</span>
                                    </#if>
                                    <#if message.type = 'warning'>
                                        <span class="pf-screen-reader">${msg("warningMessageTitle")}</span>
                                    </#if>
                                    <#if message.type = 'error'>
                                        <span class="pf-screen-reader">${msg("errorMessageTitle")}</span>
                                    </#if>
                                    <#if message.type = 'info'>
                                        <span class="pf-screen-reader">${msg("infoMessageTitle")}</span>
                                    </#if>
                                    ${kcSanitize(message.summary)?no_esc}
                                </h4>
                            </div>
                        </#if>

                        <#-- Form content (provided by each individual page template) -->
                        <#nested "form">

                        <#-- "Try another way" link (e.g. switch from OTP to WebAuthn) -->
                        <#if auth?has_content && auth.showTryAnotherWayLink() && showAnotherWayIfPresent>
                            <form id="kc-select-try-another-way-form"
                                  action="${url.loginAction}" method="post">
                                <div class="${properties.kcFormGroupClass!}">
                                    <input type="hidden" name="tryAnotherWay" value="on"/>
                                    <a href="#" id="try-another-way"
                                       onclick="document.forms['kc-select-try-another-way-form'].submit();return false;">
                                        ${msg("doTryAnotherWay")}
                                    </a>
                                </div>
                            </form>
                        </#if>

                        <#-- Optional info / registration link section -->
                        <#if displayInfo>
                            <div id="kc-info" class="${properties.kcSignUpClass!}">
                                <div id="kc-info-wrapper" class="${properties.kcInfoAreaWrapperClass!}">
                                    <#nested "info">
                                </div>
                            </div>
                        </#if>

                    </div>
                </div>

            </div>
        </div>

    </div>
</div>
</body>
</html>
</#macro>
