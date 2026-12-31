import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import { appUrl } from './urls';
import './style.css';
function App() {
  const [count, setCount] = useState(0);
  const details = window.location.pathname === appUrl('details');
  return <main>
    <p>demo’s app garden</p>
    <h1>welcome</h1>
    <p>{details ? 'Deep links work here too.' : 'Your experiment starts here.'}</p>
    <button onClick={() => setCount(value => value + 1)}>Count: {count}</button>
    <nav><a href={appUrl()}>Home</a> · <a href={appUrl('details')}>Details</a></nav>
  </main>;
}
createRoot(document.getElementById('root')!).render(<App />);
