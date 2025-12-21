// Signing Instructions for UK Legal Will & Testament Generator
// Static content from section 5 of england-wales-will-wizard.md

/**
 * Generate the signing instructions page as plain text
 */
export function generateSigningInstructions(): string {
    return `SIGNING INSTRUCTIONS (ENGLAND & WALES)

For this will to be legally valid you must:

1. Be 18 or over, making the will voluntarily and of sound mind.

2. Sign the will in writing:
   - Print the will.
   - Do not make handwritten changes after printing.

3. Sign the will in the presence of two independent witnesses:
   - Both witnesses must be present at the same time and have a clear
     view of you signing.
   - Each witness must then sign the will in your presence.
   - All three of you should sign the same document.

4. Choose suitable witnesses:
   - Each witness should be 18 or over and of sound mind.
   - A witness (or their spouse/civil partner) must NOT be a
     beneficiary in the will, or they could lose their inheritance.

5. After signing:
   - Store the original signed will safely.
   - Tell your executors where the original is kept.

If you are unsure about any step or if your circumstances are complex,
you should seek advice from a solicitor in England & Wales.

================================================================================
IMPORTANT REMINDERS
================================================================================

• This will REVOKES all previous wills you have made.

• If you marry or enter a civil partnership after making this will,
  it will usually be automatically revoked unless it was made in
  contemplation of that marriage/civil partnership.

• Keep your will under review - major life changes (births, deaths,
  divorce, acquiring property) may mean you need to update it.

• Consider making a new will rather than adding codicils, as this
  reduces the risk of errors or disputes.

================================================================================
WITNESS CHECKLIST
================================================================================

Before signing, confirm that BOTH of your witnesses:

□ Are 18 or over
□ Are of sound mind
□ Are NOT a beneficiary named in this will
□ Are NOT married to or in a civil partnership with a beneficiary
□ Can see you sign the will
□ Will sign the will in your presence AND in each other's presence

================================================================================
STORAGE ADVICE
================================================================================

After signing, you should:

□ Store the ORIGINAL signed will in a safe, accessible place
□ Tell your executor(s) where the original is kept
□ Consider registering your will with the Probate Service
□ Keep a copy for your own records (clearly marked as a copy)

Do NOT:
× Staple, clip, or attach anything to the original will
× Write on the will after signing
× Store the will in a bank safe deposit box (may be hard to access)`;
}

/**
 * Generate the signing instructions page as HTML
 */
export function generateSigningInstructionsHTML(): string {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Will Signing Instructions - England & Wales</title>
  <style>
    body {
      font-family: Arial, Helvetica, sans-serif;
      font-size: 11pt;
      line-height: 1.5;
      max-width: 800px;
      margin: 40px auto;
      padding: 40px;
      background: white;
      color: #1a1a1a;
    }
    h1 {
      font-size: 20pt;
      text-align: center;
      margin-bottom: 30px;
      color: #1e3a5f;
      border-bottom: 3px solid #1e3a5f;
      padding-bottom: 15px;
    }
    h2 {
      font-size: 14pt;
      margin-top: 30px;
      margin-bottom: 15px;
      color: #1e3a5f;
      background: #f0f4f8;
      padding: 10px 15px;
      border-left: 4px solid #1e3a5f;
    }
    ol {
      margin-left: 20px;
    }
    ol > li {
      margin-bottom: 15px;
    }
    ul {
      margin-left: 20px;
      margin-top: 8px;
    }
    li {
      margin-bottom: 6px;
    }
    .warning {
      background: #fff3cd;
      border: 1px solid #ffc107;
      border-radius: 6px;
      padding: 15px;
      margin: 20px 0;
    }
    .warning-title {
      font-weight: bold;
      color: #856404;
      margin-bottom: 10px;
    }
    .checklist {
      background: #e8f5e9;
      border: 1px solid #4caf50;
      border-radius: 6px;
      padding: 15px;
      margin: 20px 0;
    }
    .checklist-title {
      font-weight: bold;
      color: #2e7d32;
      margin-bottom: 10px;
    }
    .checkbox-item {
      margin-bottom: 8px;
    }
    .checkbox-item::before {
      content: "☐ ";
      font-size: 14pt;
    }
    .dont-list {
      color: #c62828;
    }
    .dont-list li::before {
      content: "✗ ";
    }
  </style>
</head>
<body>
  <h1>SIGNING INSTRUCTIONS<br><small>England & Wales</small></h1>
  
  <p><strong>For this will to be legally valid you must:</strong></p>
  
  <ol>
    <li>
      <strong>Be 18 or over</strong>, making the will voluntarily and of sound mind.
    </li>
    <li>
      <strong>Sign the will in writing:</strong>
      <ul>
        <li>Print the will.</li>
        <li>Do not make handwritten changes after printing.</li>
      </ul>
    </li>
    <li>
      <strong>Sign the will in the presence of two independent witnesses:</strong>
      <ul>
        <li>Both witnesses must be present at the same time and have a clear view of you signing.</li>
        <li>Each witness must then sign the will in your presence.</li>
        <li>All three of you should sign the same document.</li>
      </ul>
    </li>
    <li>
      <strong>Choose suitable witnesses:</strong>
      <ul>
        <li>Each witness should be 18 or over and of sound mind.</li>
        <li>A witness (or their spouse/civil partner) must NOT be a beneficiary in the will, or they could lose their inheritance.</li>
      </ul>
    </li>
    <li>
      <strong>After signing:</strong>
      <ul>
        <li>Store the original signed will safely.</li>
        <li>Tell your executors where the original is kept.</li>
      </ul>
    </li>
  </ol>
  
  <div class="warning">
    <div class="warning-title">⚠️ IMPORTANT REMINDERS</div>
    <ul>
      <li>This will <strong>REVOKES all previous wills</strong> you have made.</li>
      <li>If you marry or enter a civil partnership after making this will, it will usually be automatically revoked unless it was made in contemplation of that marriage/civil partnership.</li>
      <li>Keep your will under review - major life changes (births, deaths, divorce, acquiring property) may mean you need to update it.</li>
      <li>Consider making a new will rather than adding codicils, as this reduces the risk of errors or disputes.</li>
    </ul>
  </div>
  
  <h2>Witness Checklist</h2>
  <div class="checklist">
    <div class="checklist-title">Before signing, confirm that BOTH of your witnesses:</div>
    <div class="checkbox-item">Are 18 or over</div>
    <div class="checkbox-item">Are of sound mind</div>
    <div class="checkbox-item">Are NOT a beneficiary named in this will</div>
    <div class="checkbox-item">Are NOT married to or in a civil partnership with a beneficiary</div>
    <div class="checkbox-item">Can see you sign the will</div>
    <div class="checkbox-item">Will sign the will in your presence AND in each other's presence</div>
  </div>
  
  <h2>Storage Advice</h2>
  <p><strong>After signing, you should:</strong></p>
  <ul>
    <li>Store the ORIGINAL signed will in a safe, accessible place</li>
    <li>Tell your executor(s) where the original is kept</li>
    <li>Consider registering your will with the Probate Service</li>
    <li>Keep a copy for your own records (clearly marked as a copy)</li>
  </ul>
  
  <p><strong>Do NOT:</strong></p>
  <ul class="dont-list">
    <li>Staple, clip, or attach anything to the original will</li>
    <li>Write on the will after signing</li>
    <li>Store the will in a bank safe deposit box (may be hard to access)</li>
  </ul>
  
  <p style="margin-top: 40px; text-align: center; color: #666; font-size: 10pt;">
    If you are unsure about any step or if your circumstances are complex,<br>
    you should seek advice from a solicitor in England & Wales.
  </p>
</body>
</html>`;
}
