/**
 * @file        main.tsx
 * @brief       React application entry point.
 *
 * @author      Zeljko Susnjar
 * @version     1.0.0
 * @date        2026-03-01
 *
 * @copyright   Copyright (c) 2026 Zeljko Susnjar. All rights reserved.
 * @license     MIT License
 */

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
