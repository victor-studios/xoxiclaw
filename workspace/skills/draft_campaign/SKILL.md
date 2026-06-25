---
name: draft-campaign
description: Drafts personalized outreach messages for a specific audience category and channel, using XOXI's value propositions.
parameters:
  type: object
  properties:
    category:
      type: string
      enum: [Business, Institution, User, Influencer, Community, Recruiter]
      description: The target audience category.
    channel:
      type: string
      enum: [email, whatsapp, phone_script, social_dm]
      description: The outreach channel format to draft for.
    context:
      type: string
      description: Additional context about the specific recipients or campaign goal.
  required: [category, channel]
---

# Campaign Drafting Playbook

## Objective
Create compelling, personalized outreach messages that convert prospects into XOXI users or partners.

## Steps

1. **Identify Audience**: Based on the category, select the appropriate XOXI value propositions:
   - **Business**: AI candidate scoring, one-click applications, verified workers, Excel exports, public business profile.
   - **User**: Free portfolio hosting, AI profile creation, one-click apply, Europass CV, verified badges, get discovered.
   - **Institution**: Verify student credentials, help alumni build credible portfolios, official institution profile.
   - **Influencer**: Promote free portfolios, career growth content, verified professional identity.
   - **Community**: Professional networking, verified credentials, talent discovery.
   - **Recruiter**: AI candidate screening, portfolio-backed applications, match scoring.

2. **Draft Message**: Based on the channel format:

   ### Email Format
   - Subject line (compelling, under 60 chars)
   - Opening line (personalized to recipient)
   - Value proposition (2-3 key benefits)
   - Social proof or differentiator
   - Clear CTA with link to xoxi.me
   - Professional signature

   ### WhatsApp Format
   - Short greeting (1 line)
   - Core value proposition (2-3 lines)
   - CTA with link
   - Total: under 160 words

   ### Phone Script
   - Introduction (who you are, why calling)
   - Hook question (relate to their pain point)
   - Value pitch (30 seconds max)
   - Ask for interest/next step
   - Objection handling notes

   ### Social DM
   - Casual but professional opener
   - Brief value mention
   - Soft CTA (check it out, would love your thoughts)
   - Total: under 80 words

3. **Personalize**: If specific recipient context is provided, tailor the message to their industry, role, or known needs.

4. **Output**: Present the drafted message with:
   - Target category and channel
   - The full message text
   - Suggested subject line (for email)
   - Recommended send time
   - Status: "Draft" (pending operator approval)

## Quality Standards
- Every message must mention at least one specific XOXI feature.
- Never use generic marketing language — be specific and valuable.
- Include opt-out language for email campaigns.
- Keep WhatsApp messages concise and compliant with template requirements.
