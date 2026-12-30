-- Synthetic demo records for Northlight Supply (never included in schema.sql).
-- Every person, address and order below is fictional.

INSERT INTO mascots (
  id, org_id, key, name, accent, character_shape, greeting, tagline, mode, suggested,
  handoff_message, allowed_origins, ai_instructions, created_at, updated_at
) VALUES (
  'mascot-pip', 'demo', 'demo_northlight_pip', 'Pip', '#2f5d50', 'squircle',
  'Hi, I''m Pip. Ask me about sizing, shipping or a return.',
  'Northlight Supply, usually answers right away', 'ai',
  '[{"text":"How long do I have to return something?","pages":[]},{"text":"Do you ship to the EU?","pages":[]},{"text":"How does the field jacket fit?","pages":["/products/field-jacket"]}]',
  'I will pass this to the team. Leave your email and someone will come back to you today.',
  '["https://northlight.example"]',
  'Friendly and brief. Never promise a refund: that is for the team to decide.',
  strftime('%Y-%m-%dT%H:%M:%fZ','now','-60 days'), strftime('%Y-%m-%dT%H:%M:%fZ','now','-3 days')
);

INSERT INTO sources (id, org_id, mascot_id, kind, title, url, content, created_at, updated_at) VALUES
('source-returns', 'demo', 'mascot-pip', 'text', 'Returns and exchanges', NULL,
 'You can return unworn items within 30 days of delivery. Exchanges and store credit ship back free, and store credit comes with a 10% bonus. A cash refund costs $7 for the return label. Orders delivered in the EU can always be withdrawn within 14 days. Start a return with your order number and email address.',
 strftime('%Y-%m-%dT%H:%M:%fZ','now','-60 days'), strftime('%Y-%m-%dT%H:%M:%fZ','now','-12 days')),
('source-shipping', 'demo', 'mascot-pip', 'text', 'Shipping', NULL,
 'Orders placed before 2 pm Central leave the same day. The US takes 2 to 5 working days and is free over $100. The EU takes 4 to 7 working days, with duties paid at checkout, so nothing is due on delivery.',
 strftime('%Y-%m-%dT%H:%M:%fZ','now','-59 days'), strftime('%Y-%m-%dT%H:%M:%fZ','now','-20 days')),
('source-sizing', 'demo', 'mascot-pip', 'text', 'Fit guide', NULL,
 'Heavyweight Field Jacket: cut roomy enough for a sweater, take one size down for a close fit. Weatherproof Leather Boot: true to size, half sizes go up. Merino Crewneck Sweater: slim, take one size up for layering. Selvedge Straight Jean: true to size, the waist gives about 2 cm after a week.',
 strftime('%Y-%m-%dT%H:%M:%fZ','now','-58 days'), strftime('%Y-%m-%dT%H:%M:%fZ','now','-3 days'));

INSERT INTO conversations (
  id, org_id, mascot_id, token, status, unread, page_url, country, visitor_name, visitor_email,
  last_message_at, last_message_preview, created_at
) VALUES
('chat-daniel', 'demo', 'mascot-pip', 'demo-token-daniel', 'waiting_human', 1, 'https://northlight.example/returns', 'US', 'Daniel Mercer', 'd.mercer@example.com',
 strftime('%Y-%m-%dT%H:%M:%fZ','now','-6 minutes'), 'd.mercer@example.com, thanks', strftime('%Y-%m-%dT%H:%M:%fZ','now','-11 minutes')),
('chat-wholesale', 'demo', 'mascot-pip', 'demo-token-wholesale', 'waiting_human', 1, 'https://northlight.example/', 'CA', 'Priya Nair', 'priya@fernandfield.example',
 strftime('%Y-%m-%dT%H:%M:%fZ','now','-48 minutes'), 'Priya, priya@fernandfield.example', strftime('%Y-%m-%dT%H:%M:%fZ','now','-55 minutes')),
('chat-sander', 'demo', 'mascot-pip', 'demo-token-sander', 'human', 0, 'https://northlight.example/products/merino-crewneck', 'NL', 'Sander de Vries', 'sander@example.nl',
 strftime('%Y-%m-%dT%H:%M:%fZ','now','-2 hours'), 'Done: the XL is reserved for you and the label is in your inbox.', strftime('%Y-%m-%dT%H:%M:%fZ','now','-3 hours')),
('chat-jacket', 'demo', 'mascot-pip', 'demo-token-jacket', 'ai', 0, 'https://northlight.example/products/field-jacket', 'US', NULL, NULL,
 strftime('%Y-%m-%dT%H:%M:%fZ','now','-4 hours'), 'Yes. It is cut roomy enough for a sweater, so your usual size works for layering.', strftime('%Y-%m-%dT%H:%M:%fZ','now','-4 hours','-2 minutes')),
('chat-duties', 'demo', 'mascot-pip', 'demo-token-duties', 'ai', 0, 'https://northlight.example/shipping', 'IT', NULL, NULL,
 strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 day'), 'No. Duties are paid at checkout, so nothing is due on delivery.', strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 day','-3 minutes')),
('chat-hannah', 'demo', 'mascot-pip', 'demo-token-hannah', 'closed', 0, 'https://northlight.example/returns', 'US', 'Hannah Cho', 'hannah.cho@example.com',
 strftime('%Y-%m-%dT%H:%M:%fZ','now','-2 days'), 'Keep them, no need to send anything back. The refund is on its way.', strftime('%Y-%m-%dT%H:%M:%fZ','now','-2 days','-40 minutes'));

INSERT INTO messages (id, org_id, mascot_id, conversation_id, role, body, author_name, created_at) VALUES
('msg-daniel-1', 'demo', 'mascot-pip', 'chat-daniel', 'visitor', 'My boots arrived today and the left heel is scuffed. Order #1045.', NULL, strftime('%Y-%m-%dT%H:%M:%fZ','now','-11 minutes')),
('msg-daniel-2', 'demo', 'mascot-pip', 'chat-daniel', 'assistant', 'I am sorry about that. You are well inside the 30 days, and someone on the team should look at a damaged pair. Which email address is the order under?', 'Pip', strftime('%Y-%m-%dT%H:%M:%fZ','now','-10 minutes')),
('msg-daniel-3', 'demo', 'mascot-pip', 'chat-daniel', 'visitor', 'd.mercer@example.com, thanks', NULL, strftime('%Y-%m-%dT%H:%M:%fZ','now','-6 minutes')),
('msg-wholesale-1', 'demo', 'mascot-pip', 'chat-wholesale', 'visitor', 'Do you do wholesale? We run two outdoor shops in Vancouver.', NULL, strftime('%Y-%m-%dT%H:%M:%fZ','now','-55 minutes')),
('msg-wholesale-2', 'demo', 'mascot-pip', 'chat-wholesale', 'assistant', 'I do not have anything on wholesale, so I would rather not guess. Leave your name and email and the team will come back to you today.', 'Pip', strftime('%Y-%m-%dT%H:%M:%fZ','now','-54 minutes')),
('msg-wholesale-3', 'demo', 'mascot-pip', 'chat-wholesale', 'visitor', 'Priya, priya@fernandfield.example', NULL, strftime('%Y-%m-%dT%H:%M:%fZ','now','-48 minutes')),
('msg-sander-1', 'demo', 'mascot-pip', 'chat-sander', 'visitor', 'The L crewneck is too tight. Can I swap it for an XL?', NULL, strftime('%Y-%m-%dT%H:%M:%fZ','now','-3 hours')),
('msg-sander-2', 'demo', 'mascot-pip', 'chat-sander', 'assistant', 'Yes, exchanges ship back free within 30 days. The merino crewneck is slim, so one size up is right for layering. I will ask someone to set it up.', 'Pip', strftime('%Y-%m-%dT%H:%M:%fZ','now','-3 hours','+1 minutes')),
('msg-sander-3', 'demo', 'mascot-pip', 'chat-sander', 'human', 'Done: the XL is reserved for you and the label is in your inbox.', 'Robin', strftime('%Y-%m-%dT%H:%M:%fZ','now','-2 hours')),
('msg-jacket-1', 'demo', 'mascot-pip', 'chat-jacket', 'visitor', 'Will the field jacket fit over a thick sweater?', NULL, strftime('%Y-%m-%dT%H:%M:%fZ','now','-4 hours','-2 minutes')),
('msg-jacket-2', 'demo', 'mascot-pip', 'chat-jacket', 'assistant', 'Yes. It is cut roomy enough for a sweater, so your usual size works for layering.', 'Pip', strftime('%Y-%m-%dT%H:%M:%fZ','now','-4 hours')),
('msg-duties-1', 'demo', 'mascot-pip', 'chat-duties', 'visitor', 'Will I pay customs when the parcel arrives in Milan?', NULL, strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 day','-3 minutes')),
('msg-duties-2', 'demo', 'mascot-pip', 'chat-duties', 'assistant', 'No. Duties are paid at checkout, so nothing is due on delivery.', 'Pip', strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 day')),
('msg-hannah-1', 'demo', 'mascot-pip', 'chat-hannah', 'visitor', 'I ordered the socks in the wrong color. Do I really have to post them back?', NULL, strftime('%Y-%m-%dT%H:%M:%fZ','now','-2 days','-40 minutes')),
('msg-hannah-2', 'demo', 'mascot-pip', 'chat-hannah', 'assistant', 'Let me ask the team, they decide on refunds. Which email address is the order under?', 'Pip', strftime('%Y-%m-%dT%H:%M:%fZ','now','-2 days','-39 minutes')),
('msg-hannah-3', 'demo', 'mascot-pip', 'chat-hannah', 'visitor', 'hannah.cho@example.com', NULL, strftime('%Y-%m-%dT%H:%M:%fZ','now','-2 days','-35 minutes')),
('msg-hannah-4', 'demo', 'mascot-pip', 'chat-hannah', 'human', 'Keep them, no need to send anything back. The refund is on its way.', 'Robin', strftime('%Y-%m-%dT%H:%M:%fZ','now','-2 days'));
