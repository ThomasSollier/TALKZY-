// react-native-web n'affiche pas Alert : on dessine la boîte de dialogue dans la page.
import { Alert } from 'react-native';
type Choice = { text?: string; style?: string; onPress?: () => void };

Alert.alert = (title, message, buttons) => {
  const veil = document.createElement('div');
  const box = document.createElement('div');
  veil.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.65);display:flex;align-items:center;justify-content:center;padding:20px;font-family:system-ui,sans-serif';
  box.setAttribute('role', 'alertdialog');
  box.style.cssText = 'background:#16214A;color:#fff;border-radius:20px;padding:20px;max-width:340px;width:100%;display:flex;flex-direction:column;gap:10px';
  const add = (tag: string, text: string, css: string) => {
    const el = document.createElement(tag);
    el.textContent = text;
    el.style.cssText = css;
    return box.appendChild(el);
  };
  add('strong', title ?? '', 'font-size:18px');
  if (message) add('div', message, 'white-space:pre-line;color:#B4BCDA');
  for (const b of (buttons ?? [{ text: 'OK' }]) as Choice[]) {
    const background = b.style === 'destructive' ? '#E5383B' : b.style === 'cancel' ? '#2A376B' : '#1FD6C9';
    add('button', b.text ?? 'OK', `min-height:44px;border:0;border-radius:22px;font-weight:700;cursor:pointer;background:${background};color:${b.style ? '#fff' : '#0B1437'}`)
      .onclick = () => { veil.remove(); b.onPress?.(); };
  }
  veil.appendChild(box);
  document.body.appendChild(veil);
};
