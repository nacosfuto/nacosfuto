/**
 * Safely renders a status notice inside a newly opened payment gateway tab
 * using DOM APIs (`createElement` / `textContent`) with zero `innerHTML` usage.
 */
export function renderGatewayTabNotice(gatewayTab, {
  title = 'Payment Gateway Notice',
  message = '',
  titleColor = '#dc2626',
  buttonText = 'Return to Portal',
} = {}) {
  if (!gatewayTab || gatewayTab.closed) return;
  try {
    const doc = gatewayTab.document;
    const body = doc.body;
    body.replaceChildren();

    const wrapper = doc.createElement('div');
    wrapper.style.cssText =
      'min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:sans-serif;background:#f8fafc;padding:24px;text-align:center;';

    const logo = doc.createElement('img');
    logo.src = 'https://res.cloudinary.com/a2mmcttn/image/upload/v1791451674/DICT_Synergy_Logo.png';
    logo.alt = 'NACOS';
    logo.style.cssText = 'width:80px;height:80px;object-fit:contain;margin-bottom:16px;';

    const heading = doc.createElement('h2');
    heading.textContent = String(title);
    heading.style.cssText = `font-size:18px;font-weight:700;color:${titleColor};margin-bottom:8px;`;

    const desc = doc.createElement('p');
    desc.textContent = String(message);
    desc.style.cssText = 'font-size:13px;color:#64748b;max-width:400px;margin-bottom:20px;line-height:1.5;';

    const btn = doc.createElement('button');
    btn.type = 'button';
    btn.textContent = String(buttonText);
    btn.style.cssText =
      'background:#0e8040;color:white;border:none;padding:10px 24px;border-radius:8px;font-weight:600;font-size:13px;cursor:pointer;';
    btn.addEventListener('click', () => {
      try {
        gatewayTab.close();
      } catch {
        /* ignore */
      }
    });

    wrapper.append(logo, heading, desc, btn);
    body.appendChild(wrapper);
  } catch {
    try {
      gatewayTab.close();
    } catch {
      /* ignore */
    }
  }
}
