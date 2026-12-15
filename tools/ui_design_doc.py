import os, glob
SH = '/tmp/claude-0/s/768748525030/scratchpad/uishots'
RS = '/home/user/docs/test-evidence/responsive'
fig_no = [0]
def fig(board, caption):
    out = []
    files = sorted(glob.glob(f'{SH}/{board}_*.jpg'), key=lambda p: int(p.rsplit('_', 1)[1][:-4]))
    for i, f in enumerate(files):
        fig_no[0] += 1
        cap = caption if len(files) == 1 else f'{caption} (part {i+1} of {len(files)})'
        w = 'width:45%' if 'Mobile' in board else 'width:100%'
        out.append(f'<figure><img src="file://{f}" style="{w}"><figcaption>Figure {fig_no[0]}. {cap}</figcaption></figure>')
    return '\n'.join(out)
def rfig(files, caption):
    fig_no[0] += 1
    imgs = ''.join(f'<img src="file://{RS}/{f}" style="height:3.6in;max-width:48%;margin:0 4px;border:1px solid #000">' for f in files)
    return f'<figure>{imgs}<figcaption>Figure {fig_no[0]}. {caption}</figcaption></figure>'

def d13_md():
    fig_no[0] = 0
    P = []
    P.append("""## Chapter 1. Introduction

### 1.1 Purpose of the Document

This document presents the user interface (UI) and user experience (UX) design of RentTrack. It explains who the screens were designed for, the design goals the group followed, the design system (colors, typography and components), the navigation structure for each role, and the low-fidelity and high-fidelity designs of every core screen. It also describes how the designs adapt to phones, tablets and desktop computers, and how the finished interface was checked against the designs.

### 1.2 Scope

The document covers all screens of the single-office system: the public website and vendor application, the vendor portal, the staff modules of the Property Manager, Leasing Officer, Finance Officer, Compliance Officer and Front Desk, and the administration screens of the System Administrator. The behavior behind each screen is described in the Planning and Design Documents, and the database is described in the ERD and Database Description.

### 1.3 Design Sources

The design files are kept in the ui folder of the source code. Each screen is an HTML design board (for example ui/HF-Apply.dc.html), and ui/rt.css holds the shared design tokens. The figures in this document were rendered directly from those files, so they match what was handed over for development. Sample names and amounts shown inside the designs are illustrations only; the demo data of the running system comes from the synthetic seed.

### 1.4 Contribution

The UI/UX work was carried out by the group, with Khurt Jayson Vita contributing to the UI/UX design. The designs were produced with the help of AI tools as described in the AI Usage and Prompting Documentation, and every screen was reviewed and corrected by the group before it was used.
""")
    P.append("""## Chapter 2. Users and Design Goals

### 2.1 Target Users

| User | Typical device | What the design must make easy |
| :- | :- | :- |
| Applicant | Phone | Applying online step by step, taking ID and selfie photos with the camera, and following the application status |
| Vendor (tenant) | Phone | Seeing the balance, uploading proof of payment and permits, reading notices and warnings |
| Compliance Officer | Desktop | Reviewing applications and documents side by side, approving or rejecting permits |
| Leasing Officer | Desktop | Seeing which units are free, reserving units and assigning vendors |
| Finance Officer | Desktop | Generating invoices, recording payments and reviewing proofs of payment |
| Property Manager | Desktop or tablet | Overseeing vendors, violations, disputes and suspensions |
| Front Desk | Tablet or desktop | Checking quickly whether a vendor may operate, without seeing amounts |
| System Administrator | Desktop | Managing users, settings, the audit log and system health |

### 2.2 Design Goals

1. **Clarity for non-technical users.** Labels use plain words such as "Upload permit" and "Record payment" instead of technical terms. Every page has one clear title and one main action.
2. **Role-based simplicity.** Each role sees only the menus it is allowed to use, so the sidebar stays short and relevant.
3. **Mobile first for vendors and applicants.** Vendors and applicants mostly use phones, so their screens use large touch targets, a bottom navigation bar and one-column forms.
4. **Status at a glance.** Balances, permit states and standing are shown with colored badges that always include text, so meaning never depends on color alone.
5. **Errors prevented early.** Fields are checked while the user types, buttons stay disabled until a step is complete, and risky actions such as termination need a typed confirmation.
6. **Consistency.** All screens share one set of colors, fonts, buttons, tables and badges defined in a single design system.
7. **Live time labels.** Labels such as "5 days late" and countdowns are computed from dates and refresh on screen, so users never see stale numbers.
""")
    P.append("""## Chapter 3. Design Process

The group followed five steps, moving from rough layout to finished screens:

1. **Requirements review.** The group listed the screens needed for each workflow section and each role, using the System Workflow and the screen map.
2. **Low-fidelity wireframes.** Grey, colorless wireframes were drawn for all core screens to agree on structure, hierarchy and flow before choosing colors (Chapter 6).
3. **Design system.** Colors, typography, spacing and components were defined once in ui/rt.css and documented on a design system board (Chapter 4).
4. **High-fidelity designs.** Each wireframe was turned into a full-color screen with real labels, messages, validation states, empty states and error states (Chapter 7).
5. **Implementation and evaluation.** The screens were built in the application and checked on phone, tablet and desktop sizes with automated screenshots. Problems found were fixed and retested (Chapter 9).
""")
    P.append("## Chapter 4. Design System\n\n### 4.1 Color Palette\n\nThe palette uses blue as the brand color, slate grays for text and surfaces, and green, yellow, orange and red for status. Text colors meet readable contrast on white backgrounds.\n\n"
             """| Token | Hex value | Use |
| :- | :- | :- |
| Blue 600 | #2563EB | Primary buttons, links, active menu item |
| Blue 700 | #1D4ED8 | Hover state of primary buttons and links |
| Slate 900 | #0F172A | Sidebar and the vendor mobile header |
| Slate 800 | #1E293B | Page titles and headings |
| Slate 600 | #475569 | Body text |
| Slate 500 | #64748B | Secondary text and labels |
| Slate 200 | #E2E8F0 | Card borders and dividers |
| Green 600 / 700 | #16A34A / #15803D | Success, approved, up to date |
| Yellow / Orange | #A16207 / #9A3412 | Pending, expiring, pending due |
| Red 600 | #DC2626 | Errors, delinquent, expired, danger buttons |

### 4.2 Typography

The interface uses the Inter typeface, with the system font as a fallback.

| Style | Size and weight | Use |
| :- | :- | :- |
| Page title | 24 px, bold | One per page, for example "Ledger & Billing Overview" |
| Section title | 18 px, semibold | Card and section headings |
| Sub-heading | 15 px, semibold | Smaller groups inside a card |
| Key figure | 30 px, bold, tabular numbers | Amounts and counts on summary cards |
| Body and tables | 14 px, regular | Normal text and table cells |
| Label | 12 px, uppercase, spaced | Field labels and column headers |

### 4.3 Components

| Component | Description |
| :- | :- |
| Buttons | Primary (blue), secondary (white with border), success (green) and danger (red); 40 px tall with default, hover, focus, loading and disabled states |
| Cards | White panels with a light border and rounded corners that group related content |
| Summary (KPI) cards | A label, a large figure, a short note and a colored icon |
| Tables | Uppercase column headers, row hover, actions on the right; on small screens they scroll inside their card |
| Forms | Labels above fields, a red asterisk for required fields, inline error text under the field |
| Status badges | Rounded labels with text and color (see 4.4) |
| Modals | Centered dialogs for confirmations such as Assign Vendor, Reject and Terminate |
| Toasts | Short messages that confirm an action, such as "Payment recorded" |
| Icons | Simple line icons drawn with a 2 px stroke so they stay clear at small sizes |

### 4.4 Status Badges

| Badge color | Text color on fill | Example statuses |
| :- | :- | :- |
| Green | #166534 on #DCFCE7 | Approved, Up to date, Accepted, Available |
| Yellow | #854D0E on #FEF9C3 | Pending Review, Pending verification, Warning |
| Orange | #9A3412 on #FFEDD5 | Pending Due, Expiring, Final warning |
| Red | #991B1B on #FEE2E2 | Delinquent, Expired, Rejected, Suspended |
| Blue | #1E40AF on #DBEAFE | Under dispute, Reserved, information |
| Gray | #475569 on #F1F5F9 | Not uploaded, Ended, neutral states |

Figures 1 to 3 show the complete design system board with the color swatches, type scale, buttons in every state, form fields, badges and icons.
""")
    P.append(fig('Main', 'Design system board: tokens, components and icons'))
    P.append("""## Chapter 5. Information Architecture and Navigation

### 5.1 Navigation Patterns

| Area | Pattern |
| :- | :- |
| Public website | A top bar with Available units, Apply, Track my application and Log in |
| Staff and administrator screens | A dark left sidebar grouped into Main menu and Administration, a top bar with the date, search, notification bell and the user menu |
| Vendor portal on desktop | The same sidebar layout, limited to the vendor's own pages |
| Vendor portal on phone | A dark header with the menu and bell, and a bottom navigation bar for Home, Ledger, Permits and Log out |

### 5.2 Menus by Role

| Role | Menu items |
| :- | :- |
| Vendor | Dashboard, My Ledger, Payments & Proofs, Permit Compliance, My Standing, Notifications, My Profile |
| Compliance Officer | Dashboard, Review Queue, Applications, Violations, Vendors, Reports |
| Leasing Officer | Dashboard, Space Allocation, Leases, Tenants & Vendors |
| Finance Officer | Dashboard, Rent & Dues, Payments, Proofs & Reservations, Ledger, Reports |
| Property Manager | Dashboard, Space Allocation, Tenants & Vendors, Leases, Compliance, Violations, Reports |
| Front Desk | Vendor Lookup |
| System Administrator | Every module above, plus Users & Audit, System Health and Settings |

### 5.3 Main User Flows

1. **Applicant:** Available units, unit details, Apply (Account, Owner and business, Documents, Review, Submitted), then Track my application.
2. **Vendor payment:** pay at the office, Payments & Proofs, submit proof, wait for review, see the balance update.
3. **Compliance review:** Applications queue, open an application, accept or mark each document, then Verify applicant or Send back for fixes.
4. **Leasing:** Space Allocation, choose an available unit, Reserve for vendor or Assign Vendor, then the lease appears under Leases.
""")
    P.append("## Chapter 6. Low-Fidelity Wireframes\n\nThe wireframes fix the structure of each screen before any color is applied. Blue numbered dots mark validation, security and feedback points that were carried into the high-fidelity designs.\n")
    P.append(fig('Wireframes', 'Wireframes of the core screens'))
    P.append(fig('Wireframes-Admin', 'Wireframes of the administration modules'))
    P.append(fig('Wireframes-More', 'Wireframes of the role dashboards and vendor screens'))
    groups = [
        ('7.1 Public Website and Authentication', [('HF-Units', 'Public available units and floor plan'), ('Login', 'Log in with validation'), ('Auth-States', 'Login errors, lockout, logout and session states'), ('HF-Password-Recovery', 'Forgot and reset password')]),
        ('7.2 Vendor Application and Verification', [('HF-Apply', 'Apply as a vendor'), ('HF-Application-Status', 'Applicant status, reasons and resubmission'), ('HF-Applications', 'Applications queue with registry check'), ('HF-Application-Review', 'Application review and validation checklist'), ('Compliance-Review', 'Permit compliance review with reject dialog')]),
        ('7.3 Vendor Portal', [('Vendor-Portal', 'Vendor dashboard on desktop'), ('Vendor-Mobile', 'Vendor dashboard on a phone, 390 px wide'), ('Vendor-Ledger', 'My Ledger'), ('HF-Vendor-Payments', 'Reservation countdown and proof of payment upload'), ('Permit-Upload', 'Permit upload with validation'), ('HF-Vendor-Standing', 'My Standing, acknowledgment and dispute'), ('HF-Vendor-Notifications', 'Vendor notifications'), ('HF-Vendor-Account', 'Vendor profile and password')]),
        ('7.4 Staff Modules', [('Space-Allocation', 'Space allocation with Assign Vendor dialog'), ('HF-Unit-Detail', 'Unit detail'), ('HF-Unit-Form', 'Add or edit unit'), ('HF-Leases', 'Leases and assignments'), ('HF-Lease-Detail', 'Lease detail with End Assignment dialog'), ('HF-Vendors', 'Tenants and vendors'), ('HF-Vendor-Profile', 'Vendor profile'), ('Ledger-Billing', 'Ledger and billing'), ('HF-Rent-Dues', 'Rent and dues with Add Charge'), ('HF-Invoices', 'Generate invoices'), ('HF-Payments', 'Payments'), ('HF-Payment-Proofs', 'Payment proofs review and unit holds'), ('HF-Violations', 'Violations and standing')]),
        ('7.5 Dashboards and Front Desk', [('Admin-Dashboard', 'System Administrator dashboard'), ('HF-PM-Dash', 'Property Manager dashboard'), ('HF-Leasing-Dash', 'Leasing Officer dashboard'), ('HF-Finance-Dash', 'Finance Officer dashboard'), ('HF-Compliance-Dash', 'Compliance Officer dashboard'), ('HF-FrontDesk', 'Front Desk vendor lookup')]),
        ('7.6 Administration', [('Users-Audit', 'User management and audit log'), ('HF-Settings', 'System settings'), ('HF-Settings-Violations', 'Settings for violations and verification'), ('HF-System-Health', 'System health'), ('HF-Reports', 'Reports'), ('HF-Notifications', 'Staff notifications'), ('HF-Profile', 'My profile and password')]),
        ('7.7 Feedback and System States', [('Feedback-States', 'Toasts, alerts, empty, loading and error pages'), ('HF-Verify-States', 'Ban, permit and counter states'), ('HF-Mirror-States', 'Staff view and vendor view of the same event')]),
    ]
    P.append("## Chapter 7. High-Fidelity Screen Designs\n\nThis chapter presents the full-color design of every core screen, grouped by area. Each design includes its validation messages, empty states and confirmation dialogs, and copies the exact labels used in the application.\n")
    for title, items in groups:
        P.append(f'### {title}\n')
        for b, c in items:
            P.append(fig(b, c))
    P.append("""## Chapter 8. Responsive Design

The application uses one layout that adapts to the width of the screen. The breakpoints below are defined in app/rt.css.

| Screen width | Behavior |
| :- | :- |
| Above 900 px (desktop) | Full sidebar, summary cards in one row, lists side by side |
| 900 px and below (tablet) | Summary cards in two columns, lists and public unit grids stack in one column |
| 700 px and below (phone) | Vendor portal switches to the dark header and bottom navigation; page padding and titles become smaller; split panels stack; toasts span the screen |
| 640 px and below | Two-column forms become one column |
| 480 px and below | Summary cards become one column |

Wide tables keep their columns and scroll inside their card instead of making the whole page scroll sideways. Figures below show the same screens of the running system on a phone and on a desktop.
""")
    P.append(rfig(['phone_portal.jpg', 'phone_apply.jpg'], 'Vendor portal and application form on a phone (390 x 844)') if os.path.exists(f'{RS}/phone_portal.jpg') and os.path.exists(f'{RS}/phone_apply.jpg') else '')
    P.append(rfig(['phone_admin.jpg', 'phone_admin_billing.jpg'], 'Administrator dashboard and billing on a phone (390 x 844)'))
    P.append("""## Chapter 9. Usability, Accessibility and Evaluation

### 9.1 Usability Features

1. Every form shows a checklist or inline message while the user types, and the main button is enabled only when the step is valid.
2. Long tasks are split into steps with a progress bar, such as the five-step vendor application.
3. Camera capture is used for ID and selfie photos, with a frame guide, Retake and Use photo buttons.
4. Risky actions use confirmation dialogs, and termination or deactivation requires typing TERMINATE or DEACTIVATE.
5. Messages to applicants and vendors are neutral and never show internal terms; a blocked application only shows "We can't accept this online. Please visit the property office with your valid ID."

### 9.2 Accessibility Features

1. Status is never shown by color alone; each badge also carries text.
2. Text and badge colors use dark shades on light fills for readable contrast.
3. Navigation landmarks and icon buttons have accessible names (for example the "Main navigation" and "Vendor sections" labels), and decorative icons are hidden from screen readers.
4. Buttons and links have visible focus states for keyboard users, and touch targets on phones are at least 44 px.

### 9.3 Evaluation of the Implemented Interface

The finished screens were compared with the designs and checked automatically on three sizes: phone (390 x 844), tablet (768 x 1024) and desktop (1440 x 900). The check flagged any page that scrolled sideways or overflowed. Three layout problems were found and fixed:

| No. | Problem found | Fix | Retest |
| :- | :- | :- | :- |
| 1 | On phones, the Admin and Finance dashboards scrolled sideways because the summary cards stayed in one row | Cards use two columns below 900 px and one column below 480 px | Pass |
| 2 | On phones, Proofs & Reservations scrolled sideways because the list and the proof detail stayed side by side | The panels stack on screens up to 700 px and tables scroll inside their card | Pass |
| 3 | On phones, toast messages were wider than the screen | Toasts span the screen with 12 px margins up to 700 px | Pass |

After these fixes every page passed on all three sizes. The full results and screenshots are in the Testing Report.

### 9.4 Conclusion

The RentTrack interface was designed around the people who use it: simple, phone-friendly screens for vendors and applicants, and clear, data-rich screens for office staff. A single design system kept every screen consistent, the wireframes and high-fidelity designs fixed the structure and wording before development, and the automated checks confirmed that the finished interface works on phones, tablets and desktops.
""")
    return '\n\n'.join(P)
