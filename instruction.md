# System Prompt & Specification: BrainSync (Visual Note-Taking Web App)

## 1. Role & Objective
You are an expert Frontend Engineer. Your task is to generate a fully functional, production-ready single-page web application based on the specifications below. The app is named "BrainSync," a lightweight visual productivity and idea-linking tool.

---

## 2. Technical Stack Constraints
*   **Languages:** Pure HTML5, CSS3, Vanilla JavaScript (ES6+).
*   **Storage:** `Dexie.js` (Wrapper for IndexedDB) for high-capacity offline storage.
*   **Graph Visualization:** `vis-network` (Vis.js Network library) via CDN.
*   **Icons:** FontAwesome v6 via CDN.
*   **Architecture:** No build tools, no npm, no bundlers. All modular logic should link cleanly via standard HTML `<script>` tags.

---

## 3. UI Layout & Design Specifications
The UI must be an immersive **Dark Theme** using a clean, modern grid/flex layout spanning the full viewport (`100vh`, `100vw`) with `overflow: hidden`.

Split the viewport into **three distinct columns**:
1.  **Sidebar (Width: 300px):** 
    *   Top: Application Header (`BrainSync`) and a "New Note" button.
    *   Body: A scrollable container rendering cards of all saved notes fetched from Dexie DB.
2.  **Editor Area (Flex: 1):**
    *   Top: A borderless text input for the note/idea title.
    *   Middle: A responsive Multi-select dropdown field to establish links/relationships to other existing notes.
    *   Body: A large, borderless `<textarea>` for raw markdown or standard note-taking.
    *   Bottom: "Save Idea" (Primary CTA) and "Delete" (Danger action) buttons.
3.  **Visual Graph Network (Width: 400px):**
    *   A dedicated viewport container containing an interactive 2D physics-based node-link diagram rendering the relationships between notes.

### Color Palette (CSS Variables):
*   Background Main: `#121214`
*   Sidebar BG: `#1a1a1e`
*   Editor BG: `#1e1e24`
*   Text Main: `#e2e8f0`
*   Accent Purple: `#8b5cf6`

---

## 4. Database Schema & Logic (Dexie.js)
Define a database named `BrainSyncDB` with a store named `notes`.
*   **Schema Index:** `++id, title, updatedAt`
*   **Data Object Model Structure:**
    ```javascript
    {
        id: Number (auto-incremented),
        title: String,
        content: String,
        links: Array of Strings (Stores IDs of target connected notes),
        updatedAt: Number (Timestamp)
    }