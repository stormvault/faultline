import {createRoot} from 'react-dom/client';
import App from './App';

const root = createRoot(document.getElementById('root')!);

root.render(
  <main className="relative w-full h-full overflow-hidden">
    <App />
  </main>,
);
