<div class="acp-page-container">
	<div component="settings/main/header" class="row border-bottom py-2 m-0 sticky-top acp-page-main-header align-items-center">
		<div class="col-12 col-md-8 px-0 mb-1 mb-md-0">
			<h1 id="cap-settings-title" class="h4 fw-bold tracking-tight mb-0">Cap CAPTCHA</h1>
		</div>
		<div class="col-12 col-md-4 px-0 px-md-3">
			<button id="save" type="submit" form="cap-captcha-settings" class="btn btn-primary btn-sm fw-semibold ff-secondary w-100 text-center text-nowrap">{{tx("admin/admin:save-changes")}}</button>
		</div>
	</div>

	<div class="row m-0">
		<div class="col-12 col-md-8 px-0 mb-4">
			<form id="cap-captcha-settings" class="cap-captcha-settings" aria-labelledby="cap-settings-title">
				<div id="cap-save-status" class="my-3" role="status" aria-live="polite" data-pending="{{tx("cap-captcha:admin.saving")}}" data-saved="{{tx("cap-captcha:admin.saved")}}"></div>
				<div id="cap-save-error" class="alert alert-danger" role="alert" tabindex="-1" hidden>{{tx("cap-captcha:admin.save-error")}}</div>

				<fieldset class="mb-4">
					<legend class="h5 fw-bold tracking-tight">{{tx("cap-captcha:admin.protection")}}</legend>
					<div class="form-check form-switch mb-3">
						<input id="cap-login" name="login" type="checkbox" class="form-check-input" {{{ if settings.login }}}checked{{{ end }}}>
						<label for="cap-login" class="form-check-label">{{tx("cap-captcha:admin.login")}}</label>
					</div>
					<div class="form-check form-switch">
						<input id="cap-register" name="register" type="checkbox" class="form-check-input" {{{ if settings.register }}}checked{{{ end }}}>
						<label for="cap-register" class="form-check-label">{{tx("cap-captcha:admin.register")}}</label>
					</div>
				</fieldset>

				<fieldset class="mb-4">
					<legend class="h5 fw-bold tracking-tight">{{tx("cap-captcha:admin.connection")}}</legend>
					<div class="mb-3">
						<label for="cap-endpoint" class="form-label">{{tx("cap-captcha:admin.endpoint")}}</label>
						<input id="cap-endpoint" name="endpoint" type="text" inputmode="url" class="form-control" value="{settings.endpoint}" aria-describedby="cap-endpoint-help" aria-errormessage="cap-save-error" autocapitalize="none" autocorrect="off" spellcheck="false">
						<p id="cap-endpoint-help" class="form-text">{{tx("cap-captcha:admin.endpoint-help")}}</p>
					</div>
					<div class="mb-3">
						<label for="cap-secret" class="form-label">{{tx("cap-captcha:admin.secret")}}</label>
						<input id="cap-secret" name="secret" type="password" class="form-control" value="" autocomplete="new-password" autocapitalize="none" autocorrect="off" spellcheck="false" aria-describedby="cap-secret-help cap-secret-status" aria-errormessage="cap-save-error">
						<p id="cap-secret-help" class="form-text">{{tx("cap-captcha:admin.secret-help")}}</p>
						<p id="cap-secret-status" class="form-text" aria-live="polite">
							<span id="cap-secret-configured" {{{ if !settings.secretConfigured }}}hidden{{{ end }}}>{{tx("cap-captcha:admin.secret-configured")}}</span>
							<span id="cap-secret-unconfigured" {{{ if settings.secretConfigured }}}hidden{{{ end }}}>{{tx("cap-captcha:admin.secret-unconfigured")}}</span>
						</p>
					</div>
					<div class="form-check">
						<input id="cap-clear-secret" name="clearSecret" type="checkbox" class="form-check-input" aria-describedby="cap-clear-secret-help">
						<label for="cap-clear-secret" class="form-check-label">{{tx("cap-captcha:admin.clear-secret")}}</label>
					</div>
					<p id="cap-clear-secret-help" class="form-text">{{tx("cap-captcha:admin.clear-secret-help")}}</p>
				</fieldset>

				<fieldset class="mb-4">
					<legend class="h5 fw-bold tracking-tight">{{tx("cap-captcha:admin.assets")}}</legend>
					<div class="form-check mb-2">
						<input id="cap-assets-local" name="assetSource" type="radio" value="local" class="form-check-input" {{{ if (settings.assetSource == "local") }}}checked{{{ end }}}>
						<label for="cap-assets-local" class="form-check-label">{{tx("cap-captcha:admin.assets-local")}}</label>
					</div>
					<div class="form-check mb-2">
						<input id="cap-assets-jsdelivr" name="assetSource" type="radio" value="jsdelivr" class="form-check-input" {{{ if (settings.assetSource == "jsdelivr") }}}checked{{{ end }}}>
						<label for="cap-assets-jsdelivr" class="form-check-label">jsDelivr</label>
					</div>
					<div class="form-check">
						<input id="cap-assets-custom" name="assetSource" type="radio" value="custom" class="form-check-input" aria-controls="cap-custom-resources" {{{ if (settings.assetSource == "custom") }}}checked{{{ end }}}>
						<label for="cap-assets-custom" class="form-check-label">{{tx("cap-captcha:admin.assets-custom")}}</label>
					</div>
				</fieldset>

				<fieldset id="cap-custom-resources" class="mb-4" aria-describedby="cap-custom-help" {{{ if (settings.assetSource != "custom") }}}hidden disabled{{{ end }}}>
					<legend class="h5 fw-bold tracking-tight">{{tx("cap-captcha:admin.custom-resources")}}</legend>
					<p id="cap-custom-help" class="form-text">{{tx("cap-captcha:admin.custom-help")}}</p>
					<div class="mb-3">
						<label for="cap-widget-url" class="form-label">{{tx("cap-captcha:admin.widget-url")}}</label>
						<input id="cap-widget-url" name="widgetUrl" type="text" inputmode="url" class="form-control" value="{settings.widgetUrl}" required aria-describedby="cap-widget-help" autocapitalize="none" autocorrect="off" spellcheck="false">
						<p id="cap-widget-help" class="form-text">{{tx("cap-captcha:admin.widget-help")}}</p>
					</div>
					<div class="mb-3">
						<label for="cap-wasm-url" class="form-label">{{tx("cap-captcha:admin.wasm-url")}}</label>
						<input id="cap-wasm-url" name="wasmUrl" type="text" inputmode="url" class="form-control" value="{settings.wasmUrl}" required autocapitalize="none" autocorrect="off" spellcheck="false">
					</div>
					<div class="mb-3">
						<label for="cap-hashwx-url" class="form-label">{{tx("cap-captcha:admin.hashwx-url")}}</label>
						<input id="cap-hashwx-url" name="hashwxUrl" type="text" inputmode="url" class="form-control" value="{settings.hashwxUrl}" required autocapitalize="none" autocorrect="off" spellcheck="false">
					</div>
					<div class="mb-3">
						<label for="cap-pako-url" class="form-label">{{tx("cap-captcha:admin.pako-url")}}</label>
						<input id="cap-pako-url" name="pakoUrl" type="text" inputmode="url" class="form-control" value="{settings.pakoUrl}" required autocapitalize="none" autocorrect="off" spellcheck="false">
					</div>
				</fieldset>
			</form>
		</div>
	</div>
</div>
