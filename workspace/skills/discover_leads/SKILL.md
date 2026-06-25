---
name: discover-leads
description: Searches the web for professional contacts matching a given category and query, extracts structured data, and saves them to the XOXI leads database.
parameters:
  type: object
  properties:
    category:
      type: string
      enum: [Business, Institution, User, Influencer, Community, Recruiter]
      description: The target audience category for lead discovery.
    query:
      type: string
      description: Search query describing what kind of leads to find, e.g. "Software development agencies in London"
    count:
      type: number
      description: Maximum number of leads to discover (default 5, max 20)
  required: [category, query]
---

# Lead Discovery Playbook

## Objective
Find and structure professional contacts for XOXI promotion outreach.

## Steps

1. **Search**: Use `web_search` with the provided query to find relevant organizations, professionals, or communities.

2. **Browse & Extract**: For each promising result, use `browser` to visit the website and extract:
   - Organization/Person name
   - Email address (look for contact pages, "about us", footer)
   - Phone number (if available)
   - Website URL
   - Social media links (LinkedIn, Instagram, Twitter)
   - Brief description of what they do

3. **Qualify**: Score each lead 1-10 based on:
   - Relevance to XOXI's target market
   - Presence of contact information
   - Organization size/influence
   - Likelihood to benefit from XOXI (hiring needs, portfolio needs, education verification)

4. **Structure**: Format each lead as:
   ```json
   {
     "id": "lead-<uuid>",
     "name": "<name>",
     "organization": "<org>",
     "category": "<category>",
     "email": "<email>",
     "phone": "<phone>",
     "website": "<url>",
     "socialLinks": { "linkedin": "", "instagram": "", "twitter": "" },
     "outreachStatus": "Discovered",
     "qualityScore": <1-10>,
     "preferredChannel": "<email|whatsapp|phone|social>",
     "researchSource": "<where you found them>",
     "qualificationNotes": "<why they're relevant>",
     "createdAt": "<ISO timestamp>"
   }
   ```

5. **Report**: Present findings in a clean table with columns: Name, Organization, Category, Score, Email, Preferred Channel.

## Quality Standards
- Only include leads with at least one verified contact method.
- Do not fabricate email addresses or phone numbers.
- Prefer leads with publicly available professional contact information.
- Diversify sources: don't rely on a single website or directory.
