/** Approved panetti.no tracking email. Tokens are filled by tracking-mail-premium.ts. */
export const TRACKING_EMAIL_TEMPLATE = `
<!DOCTYPE html>
<html lang="{{lang}}" xmlns="http://www.w3.org/1999/xhtml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="format-detection" content="telephone=no,address=no,email=no,date=no,url=no">
  <title>{{subject}}</title>
  <!--[if mso]>
  <noscript>
    <xml>
      <o:OfficeDocumentSettings>
        <o:PixelsPerInch>96</o:PixelsPerInch>
      </o:OfficeDocumentSettings>
    </xml>
  </noscript>
  <![endif]-->
  <style type="text/css">
    html, body { margin: 0 !important; padding: 0 !important; height: 100% !important; width: 100% !important; }
    * { -ms-text-size-adjust: 100%; -webkit-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt !important; mso-table-rspace: 0pt !important; }
    table { border-collapse: collapse !important; }
    img { -ms-interpolation-mode: bicubic; border: 0; outline: none; text-decoration: none; display: block; }
    a { text-decoration: none; }
    a:hover { color: {{btn_dark}} !important; }
    a.btn:hover { background-color: {{btn_dark}} !important; border-color: {{btn_dark}} !important; }
    @media only screen and (max-width: 620px) {
      .outer-pad { padding: 0 !important; }
      .email-canvas { width: 100% !important; }
      .pad-body { padding: 32px 24px 28px 24px !important; }
      .pad-card { padding: 24px 20px !important; }
      .pad-footer { padding: 32px 24px 36px 24px !important; }
      .pad-trust { padding: 28px 16px !important; }
      .headline { font-size: 30px !important; line-height: 36px !important; }
      .hero-img { width: 100% !important; height: auto !important; }
      .tile, .tile-spacer { display: block !important; width: 100% !important; max-width: 100% !important; }
      .tile { padding: 0 0 18px 0 !important; }
      .tile-spacer { height: 0 !important; font-size: 0 !important; line-height: 0 !important; }
      .tile-img { width: 100% !important; height: auto !important; }
      .trust-col { display: block !important; width: 100% !important; padding: 12px 8px !important; }
      .trust-rule { display: none !important; width: 0 !important; height: 0 !important; overflow: hidden !important; font-size: 0 !important; line-height: 0 !important; }
      .btn { display: block !important; width: 100% !important; box-sizing: border-box !important; }
    }
  </style>
</head>
<body style="margin:0; padding:0; width:100%; background-color:#e8e2d6; font-family:Helvetica, Arial, sans-serif;">
  <div style="display:none; font-size:1px; color:#e8e2d6; line-height:1px; max-height:0; max-width:0; opacity:0; overflow:hidden;">
    {{preheader}}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;
  </div>

  <center role="article" aria-roledescription="e-post" lang="{{lang}}" style="width:100%; background-color:#e8e2d6;">
    <!--[if mso]>
    <table role="presentation" border="0" cellspacing="0" cellpadding="0" width="100%" bgcolor="#e8e2d6"><tr><td align="center">
    <![endif]-->

    <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="margin:0; padding:0; width:100%; background-color:#e8e2d6;">
      <tr>
        <td align="center" class="outer-pad" style="padding:32px 16px;">

          <!--[if mso]>
          <table role="presentation" border="0" cellspacing="0" cellpadding="0" width="600" align="center"><tr><td>
          <![endif]-->
          <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="600" class="email-canvas" style="width:100%; max-width:600px; background-color:#f6f1e8;">

            <!-- ========== SHARED HEADER ========== -->
            <tr>
              <td align="center" bgcolor="#000000" style="background-color:#000000; padding:28px 24px 26px 24px;">
                <a href="{{site}}" target="_blank" style="text-decoration:none;">
                  <img src="{{ASSET_BASE}}{{logo}}" width="{{logo_w}}" height="{{logo_h}}" alt="{{brand}}" style="display:block; width:{{logo_w}}px; height:{{logo_h}}px; border:0; margin:0 auto;">
                </a>
              </td>
            </tr>
            <!-- gold accent under header -->
            <tr>
              <td bgcolor="{{accent}}" style="background-color:{{accent}}; height:2px; line-height:2px; font-size:0; padding:0;">&nbsp;</td>
            </tr>

            <!-- ========== HERO (tracking-specific) ========== -->
{{hero_block}}
            <!-- ========== HEADLINE + GREETING ========== -->
            <tr>
              <td class="pad-body" style="padding:40px 48px 8px 48px; text-align:center;">
                <p style="margin:0 0 14px 0; padding:0; font-family:Helvetica, Arial, sans-serif; font-size:11px; line-height:14px; letter-spacing:0.22em; text-transform:uppercase; font-weight:700; color:{{accent}};">
                  {{eyebrow}}
                </p>
                <h1 class="headline" style="margin:0 0 22px 0; padding:0; font-family:Georgia, 'Times New Roman', Times, serif; font-size:36px; line-height:42px; font-weight:400; color:#1a1a1a; letter-spacing:-0.01em;">
                  {{headline}}
                </h1>
                <p style="margin:0 0 12px 0; padding:0; font-family:Helvetica, Arial, sans-serif; font-size:16px; line-height:26px; color:#1a1a1a;">
                  {{greeting}}
                </p>
                <p style="margin:0; padding:0; font-family:Helvetica, Arial, sans-serif; font-size:16px; line-height:26px; color:#1a1a1a;">
                  {{intro}}
                </p>
              </td>
            </tr>

            <!-- ========== PROGRESS TRACKER ========== -->
            <tr>
              <td style="padding:32px 36px 8px 36px;">
                <img src="{{ASSET_BASE}}tracker.png" width="528" height="39" alt="{{steps_alt}}" style="display:block; width:100%; height:auto; border:0; margin:0;">
                <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
                  <tr>
                    <td align="center" valign="top" width="25%" style="padding:8px 2px 0 2px; font-family:Helvetica, Arial, sans-serif; font-size:10px; line-height:13px; letter-spacing:0.12em; text-transform:uppercase; font-weight:700; color:#b39850;">{{step0}}</td>
                    <td align="center" valign="top" width="25%" style="padding:8px 2px 0 2px; font-family:Helvetica, Arial, sans-serif; font-size:10px; line-height:13px; letter-spacing:0.12em; text-transform:uppercase; font-weight:700; color:#b39850;">{{step1}}</td>
                    <td align="center" valign="top" width="25%" style="padding:8px 2px 0 2px; font-family:Helvetica, Arial, sans-serif; font-size:10px; line-height:13px; letter-spacing:0.12em; text-transform:uppercase; font-weight:700; color:{{btn}};">{{step2}}</td>
                    <td align="center" valign="top" width="25%" style="padding:8px 2px 0 2px; font-family:Helvetica, Arial, sans-serif; font-size:10px; line-height:13px; letter-spacing:0.12em; text-transform:uppercase; font-weight:700; color:#b0a89c;">{{step3}}</td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- ========== TRACKING CARD ========== -->
            <tr>
              <td style="padding:20px 48px 8px 48px;">
                <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%" style="background-color:#ffffff; border:1px solid #e8e0d2; border-radius:12px;">
                  <tr>
                    <td class="pad-card" style="padding:28px 28px 26px 28px; text-align:center;">
                      <p style="margin:0 0 4px 0; padding:0; font-family:Helvetica, Arial, sans-serif; font-size:11px; line-height:14px; letter-spacing:0.18em; text-transform:uppercase; font-weight:700; color:#6b6b6b;">
                        {{track_label}}
                      </p>
                      <p style="margin:0 0 6px 0; padding:0; font-family:Helvetica, Arial, sans-serif; font-size:20px; line-height:26px; font-weight:700; color:#1a1a1a; letter-spacing:0.04em; word-break:break-all;">
                        {{track_numbers}}
                      </p>
                      <p style="margin:0 0 22px 0; padding:0; font-family:Helvetica, Arial, sans-serif; font-size:13px; line-height:18px; color:#6b6b6b;">
                        {{carrier_label}}: <span style="color:#1a1a1a; font-weight:700;">{{carrier}}</span>
                      </p>
                      <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
                        <tr>
                          <td align="center">
                            <!--[if mso]>
                            <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="{{track_url}}" style="height:52px;v-text-anchor:middle;width:380px;" arcsize="50%" stroke="f" fillcolor="{{btn}}">
                              <w:anchorlock/>
                              <center style="color:{{btn_text}};font-family:Helvetica,Arial,sans-serif;font-size:16px;font-weight:bold;">{{btn_label}}</center>
                            </v:roundrect>
                            <![endif]-->
                            <!--[if !mso]><!-->
                            <a class="btn" href="{{track_url}}" target="_blank" style="display:block; width:100%; box-sizing:border-box; background-color:{{btn}}; border:1px solid {{btn}}; border-radius:28px; color:{{btn_text}}; font-family:Helvetica, Arial, sans-serif; font-size:16px; line-height:16px; font-weight:700; text-align:center; text-decoration:none; padding:17px 24px; letter-spacing:0.06em; mso-hide:all;">
                              {{btn_label}}
                            </a>
                            <!--<![endif]-->
                          </td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>
                <p style="margin:16px 0 0 0; padding:0; font-family:Helvetica, Arial, sans-serif; font-size:13px; line-height:21px; color:#6b6b6b; text-align:center;">
                  {{status_line}}
                </p>
              </td>
            </tr>

            <!-- ========== ORDER SUMMARY ========== -->
            <tr>
              <td class="pad-body" style="padding:36px 48px 8px 48px;">
                <p style="margin:0 0 18px 0; padding:0; font-family:Helvetica, Arial, sans-serif; font-size:11px; line-height:14px; letter-spacing:0.18em; text-transform:uppercase; font-weight:700; color:{{accent}};">
                  {{your_order}}
                </p>

{{order_table}}

                <p style="margin:22px 0 4px 0; padding:0; font-family:Helvetica, Arial, sans-serif; font-size:11px; line-height:14px; letter-spacing:0.18em; text-transform:uppercase; font-weight:700; color:#6b6b6b;">
                  {{addr_label}}
                </p>
                <p style="margin:0 0 4px 0; padding:0; font-family:Helvetica, Arial, sans-serif; font-size:12px; line-height:18px; color:#6b6b6b;">
                  {{order_no_label}} {{order_number}} &middot; {{order_date}}
                </p>
                <p style="margin:0; padding:0; font-family:Helvetica, Arial, sans-serif; font-size:14px; line-height:22px; color:#1a1a1a;">
                  {{address}}
                </p>
              </td>
            </tr>

{{tiles_section}}

            <!-- Help line -->
            <tr>
              <td style="padding:28px 48px 36px 48px; text-align:center;">
                <p style="margin:0; padding:0; font-family:Helvetica, Arial, sans-serif; font-size:13px; line-height:21px; color:#6b6b6b;">
                  {{help}}
                  <a href="mailto:{{mail}}" style="color:{{btn}}; text-decoration:none; font-weight:700;">{{mail}}</a>
                </p>
              </td>
            </tr>

            <!-- ========== SHARED TRUST STRIP ========== -->
            <tr>
              <td class="pad-trust" bgcolor="#141414" style="background-color:#141414; padding:28px 24px;">
                <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
                  <tr>
                    <td class="trust-col" width="33%" align="center" valign="top" style="padding:4px 8px;">
                      <p style="margin:0 0 4px 0; padding:0; font-family:Georgia, 'Times New Roman', Times, serif; font-size:18px; line-height:22px; color:{{accent}};">{{tr0}}</p>
                      <p style="margin:0; padding:0; font-family:Helvetica, Arial, sans-serif; font-size:10px; line-height:14px; letter-spacing:0.14em; text-transform:uppercase; color:#cfc6b8;">{{tr1}}</p>
                    </td>
                    <td class="trust-rule" width="1" bgcolor="#2a2a2a" style="background-color:#2a2a2a; width:1px; font-size:0; line-height:0;">&nbsp;</td>
                    <td class="trust-col" width="33%" align="center" valign="top" style="padding:4px 8px;">
                      <p style="margin:0 0 4px 0; padding:0; font-family:Georgia, 'Times New Roman', Times, serif; font-size:18px; line-height:22px; color:{{accent}};">{{tr2}}</p>
                      <p style="margin:0; padding:0; font-family:Helvetica, Arial, sans-serif; font-size:10px; line-height:14px; letter-spacing:0.14em; text-transform:uppercase; color:#cfc6b8;">{{tr3}}</p>
                    </td>
                    <td class="trust-rule" width="1" bgcolor="#2a2a2a" style="background-color:#2a2a2a; width:1px; font-size:0; line-height:0;">&nbsp;</td>
                    <td class="trust-col" width="33%" align="center" valign="top" style="padding:4px 8px;">
                      <p style="margin:0 0 4px 0; padding:0; font-family:Georgia, 'Times New Roman', Times, serif; font-size:18px; line-height:22px; color:{{accent}};">{{tr4}}</p>
                      <p style="margin:0; padding:0; font-family:Helvetica, Arial, sans-serif; font-size:10px; line-height:14px; letter-spacing:0.14em; text-transform:uppercase; color:#cfc6b8;">{{tr5}}</p>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- ========== SHARED FOOTER ========== -->
            <tr>
              <td class="pad-footer" bgcolor="#000000" align="center" style="background-color:#000000; padding:36px 32px 40px 32px;">
                <a href="{{site}}" target="_blank" style="text-decoration:none;">
                  <img src="{{ASSET_BASE}}{{logo_sm}}" width="100" height="{{logo_sm_h}}" alt="{{brand}}" style="display:block; width:100px; height:{{logo_sm_h}}px; border:0; margin:0 auto 16px auto;">
                </a>
                <p style="margin:0 0 18px 0; padding:0; font-family:Helvetica, Arial, sans-serif; font-size:13px; line-height:20px; color:#cfc6b8;">
                  <a href="mailto:{{mail}}" style="color:{{accent}}; text-decoration:none;">{{mail}}</a>
                </p>
{{social}}
                <p style="margin:0; padding:0; font-family:Helvetica, Arial, sans-serif; font-size:11px; line-height:18px; color:#8a847a;">
                  {{brand}} &ndash; {{tag}} |
                  <a href="{{site}}" target="_blank" style="color:#8a847a; text-decoration:none;">{{site_host}}</a>
                </p>
              </td>
            </tr>

          </table>
          <!--[if mso]>
          </td></tr></table>
          <![endif]-->

        </td>
      </tr>
    </table>

    <!--[if mso]>
    </td></tr></table>
    <![endif]-->
  </center>
</body>
</html>
`
