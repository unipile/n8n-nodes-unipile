import type { IHttpRequestMethods } from "n8n-workflow";

export type Field = "string" | "boolean" | "number" | "array" | "json" | "secret" | "secretJson" | "recipients" | "timer" | string[];

export interface Parameters {
  resource: string;
  operation: string;
  required?: string[];
  query?: Record<string, Field>;
  body?: Record<string, Field>;
}

export interface Route extends Parameters {
  label: string;
  method: IHttpRequestMethods;
  // Relative to /v2 for Core operations, /v2/{account_id} for Methods.
  path: string;
}

// These fields complement the existing node forms and their request mappings.
export const EXTENSIONS: Parameters[] = [
  {
    resource: "messaging", operation: "startChat",
    body: { name: "string", attachments: "array", specifics: "json" },
  },
  {
    resource: "messaging", operation: "sendMessage",
    body: { quote_id: "string", attachments: "array", specifics: "json" },
  },
  {
    resource: "email", operation: "send",
    body: { from: "json", reply_to: "array", reply_to_provider_id: "string", attachments: "array", custom_headers: "array", tracking_options: "json" },
  },
  {
    resource: "linkedinClassic", operation: "sendInvitation",
    body: { specifics: "json" },
  },
  {
    resource: "post", operation: "create",
    body: {
      attachments: "array",
      can_read: ["anyone", "relations_only"],
      can_comment: ["anyone", "relations_only", "no_one"],
      quoted_post_id: "string",
      post_as: "string",
      specifics: "json",
    },
  },
  {
    resource: "post", operation: "addReaction",
    body: { react_as: "string" },
  },
  {
    resource: "post", operation: "comment",
    body: { comment_as: "string", attachments: "array" },
  },
  {
    resource: "linkedinClassic", operation: "getSearchParameters",
    query: { offset: "number", limit: "number", cursor: "string" },
  },
  {
    resource: "linkedinClassic", operation: "searchJobs",
    query: { offset: "number", limit: "number", cursor: "string" },
  },
  {
    resource: "linkedinRecruiter", operation: "getSearchParameters",
    query: { offset: "number", limit: "number", cursor: "string" },
    body: { source: ["SEARCH", "JOB_POSTING", "APPLICANTS", "PIPELINE", "JOBS"], project_id: "string", stage_id: "string" },
  },
  {
    resource: "linkedinSalesNavigator", operation: "searchFromUrl",
    query: { offset: "number", limit: "number", cursor: "string" },
  },
  {
    resource: "linkedinSalesNavigator", operation: "getSearchParameters",
    query: { offset: "number", limit: "number", cursor: "string" },
  },
  {
    resource: "linkedinSalesNavigator", operation: "searchPeople",
    query: { offset: "number", limit: "number", cursor: "string" },
  },
  {
    resource: "account", operation: "list",
    query: {
      account_scope_id: "string",
      status: ["running", "errored", "disconnected", "degraded", "partial"],
      provider: ["linkedin", "mock", "whatsapp", "google", "outlook", "imap", "telegram", "instagram", "facebook", "google_messages"],
      search: "string",
      offset: "string",
      limit: "string",
    },
  },
];

export const ROUTES: Route[] = [
  {
    resource: "messaging", operation: "joinChat", label: "Join a Chat",
    method: "POST", path: "/chats/join",
    required: ["invite_code"],
    body: { invite_code: "string" },
  },
  {
    resource: "messaging", operation: "getChatInviteLink", label: "Get a Chat's Invite Link",
    method: "GET", path: "/chats/{chat_id}/invite-link",
  },
  {
    resource: "messaging", operation: "resetChatInviteLink", label: "Reset a Chat's Invite Link",
    method: "POST", path: "/chats/{chat_id}/invite-link/reset",
  },
  {
    resource: "messaging", operation: "updateChat", label: "Update a Chat",
    method: "PATCH", path: "/chats/{chat_id}",
    body: {
      name: "string",
      picture: "json",
      pin_status: "boolean",
      archive_status: "boolean",
      label: "string",
      muted_until: "json",
      read_status: "boolean",
      disappearing_messages_timer: "timer",
    },
  },
  {
    resource: "messaging", operation: "getChatPicture", label: "Get a Chat Picture",
    method: "GET", path: "/chats/{chat_id}/picture",
  },
  {
    resource: "messaging", operation: "startChatFromInbox", label: "Start a Chat from Inbox",
    method: "POST", path: "/inboxes/{inbox_id}/chats/send",
    required: ["text", "users_ids"],
    body: { text: "string", name: "string", users_ids: "recipients", attachments: "array", specifics: "json" },
  },
  {
    resource: "messaging", operation: "acceptChatRequest", label: "Accept a Chat Request",
    method: "POST", path: "/inboxes/{inbox_id}/chats/{chat_id}/accept",
  },
  {
    resource: "messaging", operation: "starMessage", label: "Star a Message",
    method: "POST", path: "/chats/{chat_id}/messages/{message_id}/star",
    required: ["star_status"],
    body: { star_status: "boolean" },
  },
  {
    resource: "messaging", operation: "pinMessage", label: "Pin a Message",
    method: "POST", path: "/chats/{chat_id}/messages/{message_id}/pin",
    required: ["pin_status"],
    body: { pin_status: "boolean", specifics: "json" },
  },
  {
    resource: "messaging", operation: "addParticipant", label: "Add a Chat Participant",
    method: "POST", path: "/chats/{chat_id}/participants",
    required: ["user_id"],
    body: { user_id: "string", fallback_to_invite: "boolean" },
  },

  {
    resource: "email", operation: "createDraft", label: "Create a Draft",
    method: "POST", path: "/drafts",
    required: ["to"],
    body: {
      html: "string",
      plain_text: "string",
      subject: "string",
      from: "json",
      to: "array",
      cc: "array",
      bcc: "array",
      reply_to: "array",
      reply_to_message_id: "string",
      attachments: "array",
      tracking_options: "json",
    },
  },
  {
    resource: "email", operation: "updateDraft", label: "Update a Draft",
    method: "PATCH", path: "/drafts/{draft_id}",
    body: {
      html: "string",
      plain_text: "string",
      subject: "string",
      from: "json",
      to: "array",
      cc: "array",
      bcc: "array",
      reply_to: "array",
      reply_to_message_id: "string",
      attachments: "array",
      tracking_options: "json",
      specifics: "json",
    },
  },

  {
    resource: "user", operation: "updateUserProfile", label: "Update a User Profile",
    method: "PATCH", path: "/users/{user_id}",
    body: {
      first_name: "string",
      last_name: "string",
      description: "string",
      location: "string",
      bio: "string",
      picture: "json",
      background_picture: "json",
      specifics: "json",
    },
  },
  {
    resource: "user", operation: "getUserPresence", label: "Get a User Presence",
    method: "GET", path: "/users/{user_id}/presence",
  },
  {
    resource: "user", operation: "blockUser", label: "Block a User",
    method: "POST", path: "/users/me/block/{user_id}",
  },
  {
    resource: "user", operation: "unblockUser", label: "Unblock a User",
    method: "POST", path: "/users/me/unblock/{user_id}",
    body: { specifics: "secretJson" },
  },

  {
    resource: "post", operation: "resolvePostDraft", label: "Resolve a Post Draft",
    method: "GET", path: "/posts/drafts/{draft_id}",
  },
  {
    resource: "post", operation: "createStory", label: "Create a Story",
    method: "POST", path: "/posts/stories",
    required: ["attachment"],
    body: { attachment: "json", text: "string", specifics: "json" },
  },
  {
    resource: "post", operation: "removePostReaction", label: "Remove Reaction from a Post",
    method: "DELETE", path: "/posts/{post_id}/reactions",
    required: ["reaction"],
    body: { reaction: "string", react_as: "string" },
  },
  {
    resource: "post", operation: "getPostRepostsList", label: "List Post's Reposts",
    method: "GET", path: "/posts/{post_id}/reposts",
    query: { offset: "number", cursor: "string", limit: "number" },
  },
  {
    resource: "post", operation: "replyToComment", label: "Reply to a Comment",
    method: "POST", path: "/posts/{post_id}/comments/{comment_id}",
    required: ["text"],
    body: { text: "string", comment_as: "string", attachments: "array" },
  },
  {
    resource: "post", operation: "pinPostComment", label: "Pin a Comment",
    method: "POST", path: "/posts/{post_id}/comments/{comment_id}/pin",
  },
  {
    resource: "post", operation: "unpinPostComment", label: "Unpin a Comment",
    method: "DELETE", path: "/posts/{post_id}/comments/{comment_id}/pin",
  },
  {
    resource: "post", operation: "addPostCommentReaction", label: "Add Reaction to a Comment",
    method: "POST", path: "/posts/{post_id}/comments/{comment_id}/reactions",
    required: ["reaction"],
    body: { reaction: "string", react_as: "string" },
  },
  {
    resource: "post", operation: "removePostCommentReaction", label: "Remove Reaction from a Comment",
    method: "DELETE", path: "/posts/{post_id}/comments/{comment_id}/reactions",
    required: ["reaction"],
    body: { reaction: "string", react_as: "string" },
  },

  {
    resource: "group", operation: "getGroupPostsList", label: "List Group's Posts",
    method: "GET", path: "/groups/{group_id}/posts",
    query: { offset: "number", cursor: "string", limit: "number" },
  },
  {
    resource: "group", operation: "createGroupPost", label: "Create a Post in a Group",
    method: "POST", path: "/groups/{group_id}/posts",
    required: ["text"],
    body: { text: "string", attachments: "array" },
  },
  {
    resource: "group", operation: "performGroupsSearch", label: "Perform Groups Search",
    method: "POST", path: "/search/groups",
    required: ["keywords"],
    query: { cursor: "string", limit: "number" },
    body: { keywords: "string", is_member: "boolean", is_public: "boolean" },
  },
  {
    resource: "group", operation: "createGroup", label: "Create a Group",
    method: "POST", path: "/groups",
    required: ["name"],
    body: { name: "string", description: "string", is_public: "boolean" },
  },
  {
    resource: "group", operation: "getGroup", label: "Get a Group",
    method: "GET", path: "/groups/{group_id}",
  },
  {
    resource: "group", operation: "joinGroup", label: "Join a Group",
    method: "POST", path: "/groups/{group_id}/join",
  },
  {
    resource: "group", operation: "getGroupMembersList", label: "List Group's Members",
    method: "GET", path: "/groups/{group_id}/members",
    query: { cursor: "string", limit: "number" },
  },
  {
    resource: "group", operation: "addGroupMember", label: "Add a Member to a Group",
    method: "POST", path: "/groups/{group_id}/members",
    required: ["user_id"],
    body: { user_id: "string" },
  },
  {
    resource: "group", operation: "getGroupEventsList", label: "List Group's Events",
    method: "GET", path: "/groups/{group_id}/events",
    query: { cursor: "string", limit: "number", period: ["upcoming", "past"] },
  },

  {
    resource: "community", operation: "performCommunitiesSearch", label: "Perform Communities Search",
    method: "POST", path: "/search/communities",
    required: ["keywords"],
    query: { cursor: "string", limit: "number" },
    body: { keywords: "string" },
  },
  {
    resource: "community", operation: "createCommunity", label: "Create a Community",
    method: "POST", path: "/communities",
    required: ["name"],
    body: { name: "string", description: "string" },
  },
  {
    resource: "community", operation: "getCommunity", label: "Get a Community",
    method: "GET", path: "/communities/{community_id}",
  },
  {
    resource: "community", operation: "updateCommunity", label: "Update a Community",
    method: "PATCH", path: "/communities/{community_id}",
    body: { name: "string", description: "string", join_approval: "boolean" },
  },
  {
    resource: "community", operation: "joinCommunity", label: "Join a Community",
    method: "POST", path: "/communities/{community_id}/join",
  },
  {
    resource: "community", operation: "leaveCommunity", label: "Leave a Community",
    method: "POST", path: "/communities/{community_id}/leave",
  },
  {
    resource: "community", operation: "getCommunityMembersList", label: "List Community's Members",
    method: "GET", path: "/communities/{community_id}/members",
    query: { cursor: "string", limit: "number" },
  },
  {
    resource: "community", operation: "addCommunityMember", label: "Add a Member to a Community",
    method: "POST", path: "/communities/{community_id}/members",
    required: ["user_id"],
    body: { user_id: "string" },
  },
  {
    resource: "community", operation: "updateCommunityMember", label: "Update a Member of a Community",
    method: "PATCH", path: "/communities/{community_id}/members/{user_id}",
    required: ["is_admin"],
    body: { is_admin: "boolean" },
  },
  {
    resource: "community", operation: "removeCommunityMember", label: "Remove a Member from a Community",
    method: "DELETE", path: "/communities/{community_id}/members/{user_id}",
  },
  {
    resource: "community", operation: "getCommunityJoinRequestsList", label: "List Community's Join Requests",
    method: "GET", path: "/communities/{community_id}/join-requests",
  },
  {
    resource: "community", operation: "acceptCommunityJoinRequest", label: "Accept a Community's Join Request",
    method: "POST", path: "/communities/{community_id}/join-requests/{request_id}/accept",
  },
  {
    resource: "community", operation: "cancelCommunityJoinRequest", label: "Refuse a Community's Join Request",
    method: "POST", path: "/communities/{community_id}/join-requests/{request_id}/cancel",
  },
  {
    resource: "community", operation: "getCommunityInviteLink", label: "Get a Community's Invite Link",
    method: "GET", path: "/communities/{community_id}/invite-link",
  },
  {
    resource: "community", operation: "resetCommunityInviteLink", label: "Reset a Community's Invite Link",
    method: "POST", path: "/communities/{community_id}/invite-link/reset",
  },
  {
    resource: "community", operation: "getCommunityChatsList", label: "List Community's Chats",
    method: "GET", path: "/communities/{community_id}/chats",
  },
  {
    resource: "community", operation: "addCommunityChat", label: "Add a Chat to a Community",
    method: "POST", path: "/communities/{community_id}/chats",
    body: { chat_id: "string", name: "string" },
  },
  {
    resource: "community", operation: "removeCommunityChat", label: "Remove a Chat from a Community",
    method: "DELETE", path: "/communities/{community_id}/chats/{chat_id}",
  },

  {
    resource: "socialEvent", operation: "performEventsSearch", label: "Perform Events Search",
    method: "POST", path: "/search/events",
    required: ["keywords"],
    query: { cursor: "string", limit: "number" },
    body: { keywords: "string", start_date: "string", end_date: "string", location: "array", category: "array" },
  },
  {
    resource: "socialEvent", operation: "createEvent", label: "Create an Event",
    method: "POST", path: "/events",
    required: ["name", "start_at"],
    body: {
      name: "string",
      start_at: "string",
      end_at: "string",
      timezone: "string",
      description: "string",
      is_online: "boolean",
      online_url: "string",
      location: "string",
      visibility: ["public", "private", "friends", "group"],
      group_id: "string",
      invite_group_members: "boolean",
      co_host_ids: "array",
      can_attendees_invite: "boolean",
      is_attendees_list_hidden: "boolean",
    },
  },
  {
    resource: "socialEvent", operation: "getEvent", label: "Get an Event",
    method: "GET", path: "/events/{event_id}",
  },
  {
    resource: "socialEvent", operation: "deleteEvent", label: "Delete an Event",
    method: "DELETE", path: "/events/{event_id}",
  },
  {
    resource: "socialEvent", operation: "getEventAttendeesList", label: "List Event's Attendees",
    method: "GET", path: "/events/{event_id}/attendees",
    query: { cursor: "string", limit: "number", status: ["yes", "maybe", "no", "noreply"] },
  },
  {
    resource: "socialEvent", operation: "addEventAttendee", label: "Invite a User to an Event",
    method: "POST", path: "/events/{event_id}/attendees",
    required: ["user_id"],
    body: { user_id: "string" },
  },
  {
    resource: "socialEvent", operation: "setEventRsvp", label: "Respond to an Event",
    method: "POST", path: "/events/{event_id}/rsvp",
    required: ["status"],
    body: { status: ["yes", "maybe", "no"] },
  },

  {
    resource: "facebook", operation: "performFacebookPeopleSearch", label: "Perform Facebook People Search",
    method: "POST", path: "/facebook/search/people",
    required: ["keywords"],
    query: { cursor: "string", limit: "number" },
    body: { keywords: "string", network_distance: "array", connections_of: "string", location: "array", school: "array", company: "array" },
  },
  {
    resource: "facebook", operation: "performFacebookPagesSearch", label: "Perform Facebook Pages Search",
    method: "POST", path: "/facebook/search/pages",
    required: ["keywords"],
    query: { cursor: "string", limit: "number" },
    body: { keywords: "string", location: "array" },
  },
  {
    resource: "facebook", operation: "performFacebookPostsSearch", label: "Perform Facebook Posts Search",
    method: "POST", path: "/facebook/search/posts",
    required: ["keywords"],
    query: { cursor: "string", limit: "number" },
    body: {
      keywords: "string",
      sort_by: ["most_relevant", "most_recent"],
      seen: "boolean",
      start_date: "string",
      end_date: "string",
      posted_by: "json",
      location: "array",
    },
  },
  {
    resource: "facebook", operation: "getFacebookSearchParameters", label: "List Facebook Search Parameters",
    method: "GET", path: "/facebook/search/parameters",
    required: ["type"],
    query: { type: ["location", "school", "company", "event_category"], keywords: "string", limit: "number" },
  },

  {
    resource: "linkedinClassic", operation: "getProfileViews", label: "List Profile Views",
    method: "GET", path: "/linkedin/analytics/profile-views",
    query: {
      sort_by: ["DATE", "RELEVANCE"],
      date_range: "number",
      industry: "array",
      company: "array",
      location: "array",
      details_sections: "array",
      offset: "number",
      limit: "number",
    },
  },
  {
    resource: "linkedinClassic", operation: "sendCompanyFollowInvitation", label: "Invite Members to Follow a Company",
    method: "POST", path: "/linkedin/company/{company_id}/follow-requests",
    required: ["member_ids"],
    body: { member_ids: "array" },
  },
  {
    resource: "linkedinClassic", operation: "getCompanyFollowInvitationCredits", label: "Get Company Follow Request Credits",
    method: "GET", path: "/linkedin/company/{company_id}/follow-requests/credits",
  },
  {
    resource: "linkedinClassic", operation: "listClassicUserJobPostings", label: "List User Job Postings",
    method: "GET", path: "/linkedin/jobs",
    required: ["state"],
    query: { state: "array", offset: "number", limit: "number", cursor: "string" },
  },
  {
    resource: "linkedinClassic", operation: "getClassicApplicants", label: "List Job Posting Applicants",
    method: "POST", path: "/linkedin/jobs/{job_id}/applicants",
    query: { offset: "number", limit: "number", cursor: "string" },
    body: {
      ratings: "array",
      keywords: "string",
      sort_by: ["APPLIED_DATE", "FIRST_NAME", "LAST_NAME"],
      location: "array",
      years_of_experience: "array",
      skills: "array",
    },
  },
  {
    resource: "linkedinClassic", operation: "listPollVotes", label: "List Poll Votes",
    method: "GET", path: "/linkedin/posts/{post_id}/poll/votes",
    query: { option_id: "string", cursor: "string", limit: "number" },
  },

  {
    resource: "linkedinRecruiter", operation: "getRecruiterHiringProjectList", label: "List Projects",
    method: "GET", path: "/linkedin/recruiter/projects",
    query: {
      status: "array",
      sort_by: [
        "LAST_USED_BY_ME",
        "MOST_USED_BY_ME",
        "LAST_VIEWED_BY_ME",
        "NEWEST_TO_OLDEST",
        "OLDEST_TO_NEWEST",
        "ALPHABETICAL",
        "REVERSE_ALPHABETICAL",
      ],
      keywords: "string",
      offset: "number",
      limit: "number",
      cursor: "string",
    },
  },
  {
    resource: "linkedinRecruiter", operation: "getRecruiterTalentPoolApplicants", label: "List Job Posting Applicants",
    method: "POST", path: "/linkedin/recruiter/projects/{project_id}/talent-pool/applicants",
    query: { cursor: "string", limit: "number" },
    body: {
      keywords: "string",
      sort_by: ["SCREENING_REQUIREMENTS", "RELEVANCE", "NEWEST_FIRST", "ALPHABETICAL"],
      spotlights: "array",
      location: "array",
      company: "json",
      skills: "array",
      school: "json",
      industry: "array",
      job_title: "array",
      spoken_language: "array",
      spoken_language_proficiency: ["ELEMENTARY", "LIMITED_WORKING", "PROFESSIONAL_WORKING", "FULL_PROFESSIONAL", "NATIVE_OR_BILINGUAL"],
      network_distance: "array",
      years_of_experience: "json",
      years_in_current_position: "json",
      years_in_current_company: "json",
      degree: "json",
      field_of_study: "json",
      seniority: "array",
      job_function: "array",
      current_company: "json",
      company_size: "array",
      tags: "json",
    },
  },
  {
    resource: "linkedinRecruiter", operation: "getRecruiterTalentPoolApplyStarters", label: "List Job Posting Apply Starters",
    method: "POST", path: "/linkedin/recruiter/projects/{project_id}/talent-pool/apply-starters",
    query: { cursor: "string", limit: "number" },
    body: {
      keywords: "string",
      spotlights: "array",
      location: "array",
      company: "json",
      skills: "array",
      school: "json",
      industry: "array",
      job_title: "array",
      spoken_language: "array",
      spoken_language_proficiency: ["ELEMENTARY", "LIMITED_WORKING", "PROFESSIONAL_WORKING", "FULL_PROFESSIONAL", "NATIVE_OR_BILINGUAL"],
      network_distance: "array",
      years_of_experience: "json",
      years_in_current_position: "json",
      years_in_current_company: "json",
      degree: "json",
      field_of_study: "json",
      seniority: "array",
      job_function: "array",
      current_company: "json",
      company_size: "array",
      tags: "json",
      sort_by: ["NEWEST_FIRST", "ALPHABETICAL"],
    },
  },
  {
    resource: "linkedinRecruiter", operation: "getRecruiterJobPostingList", label: "List Job Postings",
    method: "GET", path: "/linkedin/recruiter/jobs",
    query: {
      state: "array",
      sort_by: ["LAST_ACCESS_TIME", "CHRONOLOGICAL", "REVERSE_CHRONOLOGICAL"],
      location: "array",
      job_poster: "array",
      contract: "array",
      workplace_type: "array",
      offset: "number",
      limit: "number",
      cursor: "string",
    },
  },
  {
    resource: "linkedinRecruiter", operation: "signOutRecruiterSession", label: "Sign Out of the Current Recruiter Session",
    method: "POST", path: "/linkedin/recruiter/sessions/sign-out",
  },
  {
    resource: "linkedinRecruiter", operation: "signOutOtherRecruiterSessions", label: "Sign Out of Other Recruiter Sessions",
    method: "POST", path: "/linkedin/recruiter/sessions/sign-out-others",
  },

  {
    resource: "linkedinSalesNavigator", operation: "performSalesCompaniesSearch", label: "Perform Companies Search",
    method: "POST", path: "/linkedin/sales-navigator/search/companies",
    query: { offset: "number", limit: "number", cursor: "string" },
    body: {
      keywords: "string",
      save_search: "json",
      load_saved_search: "json",
      load_recent_search: "json",
      annual_revenue: "json",
      headcount: "array",
      headcount_growth: "json",
      location: "json",
      postal_code: "json",
      industry: "json",
      followers: "array",
      department_headcount: "json",
      department_headcount_growth: "json",
      fortune: "array",
      spotlights: "array",
      saved_accounts: "boolean",
      account_list: "json",
    },
  },
  {
    resource: "linkedinSalesNavigator", operation: "getSalesLeadLists", label: "Get Lead Lists",
    method: "GET", path: "/linkedin/sales-navigator/lead-lists",
    query: { offset: "number", limit: "number", cursor: "string" },
  },
  {
    resource: "linkedinSalesNavigator", operation: "browseSalesLeadList", label: "Browse a Lead List",
    method: "POST", path: "/linkedin/sales-navigator/lead-lists/{list_id}",
    query: { offset: "number", limit: "number", cursor: "string" },
    body: {
      spotlight: ["RECENT_POSITION_CHANGE", "RECENTLY_POSTED_ON_LINKEDIN", "FOLLOW_YOUR_COMPANY", "SHARE_EXPERIENCE"],
      sort_by: ["DATE_ADDED", "ACCOUNT", "NAME", "OUTREACH_ACTIVITY"],
      sort_order: ["ASCENDING", "DESCENDING"],
    },
  },
  {
    resource: "linkedinSalesNavigator", operation: "getSalesAccountLists", label: "Get Account Lists",
    method: "GET", path: "/linkedin/sales-navigator/account-lists",
    query: { offset: "number", limit: "number", cursor: "string" },
  },
  {
    resource: "linkedinSalesNavigator", operation: "browseSalesAccountList", label: "Browse an Account List",
    method: "POST", path: "/linkedin/sales-navigator/account-lists/{list_id}",
    query: { offset: "number", limit: "number", cursor: "string" },
    body: {
      persona: "string",
      filter: ["STARRED", "GROWTH_ALERTS", "RISK_ALERTS"],
      sort_by: ["DATE_ADDED", "NAME"],
      sort_order: ["ASCENDING", "DESCENDING"],
    },
  },

  {
    resource: "instagram", operation: "exploreInstagramPostsAndReels", label: "Explore Posts & Reels",
    method: "GET", path: "/instagram/search/posts",
    query: { search_keyword: "string", cursor: "string" },
  },
  {
    resource: "instagram", operation: "searchInstagramUsers", label: "Search Users",
    method: "GET", path: "/instagram/search/people",
    required: ["keywords"],
    query: { keywords: "string", limit: "number" },
  },
  {
    resource: "instagram", operation: "searchInstagramHashtags", label: "Search Hashtags",
    method: "GET", path: "/instagram/search/hashtags",
    required: ["keywords"],
    query: { keywords: "string", limit: "number" },
  },

  {
    resource: "whatsappChannel", operation: "getWhatsappChannelsList", label: "List WhatsApp Channels",
    method: "GET", path: "/whatsapp/channels",
    query: { offset: "number", cursor: "string", limit: "number" },
  },
  {
    resource: "whatsappChannel", operation: "getWhatsappChannel", label: "Get a WhatsApp Channel",
    method: "GET", path: "/whatsapp/channels/{channel_id}",
  },
  {
    resource: "whatsappChannel", operation: "getWhatsappChannelMessagesList", label: "List WhatsApp Channel Messages",
    method: "GET", path: "/whatsapp/channels/{channel_id}/messages",
    query: { before: "string", after: "string", user_id: "string", offset: "number", cursor: "string", limit: "number" },
  },
  {
    resource: "whatsappChannel", operation: "getWhatsappChannelMessage", label: "Get a WhatsApp Channel Message",
    method: "GET", path: "/whatsapp/channels/{channel_id}/messages/{message_id}",
  },
  {
    resource: "whatsappChannel", operation: "sendWhatsappChannelMessage", label: "Send a WhatsApp Channel Message",
    method: "POST", path: "/whatsapp/channels/{channel_id}/messages/send",
    required: ["text"],
    body: { text: "string", attachments: "array" },
  },

  {
    resource: "outlookCategory", operation: "getEmailCategories", label: "List Email Categories",
    method: "GET", path: "/outlook/email-categories",
  },
  {
    resource: "outlookCategory", operation: "createEmailCategory", label: "Create an Email Category",
    method: "POST", path: "/outlook/email-categories",
    required: ["name"],
    body: { name: "string", color: "string" },
  },
  {
    resource: "outlookCategory", operation: "deleteEmailCategory", label: "Delete an Email Category",
    method: "DELETE", path: "/outlook/email-categories/{category_name}",
  },
  {
    resource: "outlookCategory", operation: "getCategoryEmailsList", label: "List Category Emails",
    method: "GET", path: "/outlook/email-categories/{category_name}/emails",
    query: {
      q: "string",
      meta_only: "boolean",
      to: "string",
      from: "string",
      any_email: "string",
      has_attachment: "boolean",
      is_starred: "boolean",
      is_unread: "boolean",
      before: "string",
      exclude_folder: "string",
      after: "string",
      offset: "number",
      cursor: "string",
      limit: "number",
    },
  },

  {
    resource: "auth", operation: "solveCheckpoint", label: "Solve a Checkpoint",
    method: "POST", path: "/auth/checkpoint",
    required: ["code", "intent_id"],
    body: { code: "secret", credential: "secret", intent_id: "string" },
  },
  {
    resource: "auth", operation: "startAuthIntent", label: "Start Auth Intent",
    method: "POST", path: "/auth/intent",
    required: ["provider"],
    body: {
      provider: ["linkedin", "whatsapp", "google", "outlook", "imap", "telegram", "instagram", "facebook", "google_messages", "mock"],
      credentials: "secretJson",
      config: "secretJson",
      user_agent: "string",
      device_session: "secretJson",
      google_account_index: "number",
      google_account_email: "string",
      user_timezone: "string",
      user_language: "string",
      user_languages: "array",
      oauth_callback_redirect_uri: "string",
      login_hint: "string",
      account_scope_id: "string",
      state: "string",
      account_id: "string",
      unilogin: "boolean",
    },
  },
  {
    resource: "auth", operation: "createAuthLink", label: "Create Auth Link",
    method: "POST", path: "/auth/link",
    required: ["expires_on", "redirect_uri"],
    body: {
      expires_on: "string",
      domain: "string",
      redirect_uri: "string",
      state: "string",
      config: "secretJson",
      providers: "json",
      account_scope_id: "string",
      account_id: "string",
    },
  },

  {
    resource: "account", operation: "updateAccount", label: "Update an Account",
    method: "PATCH", path: "/accounts/{account_id}",
    body: { account_scope_id: "string", metadata: "json", auto_proxy_country: "string", allow_country_fallback: "boolean", proxy: "secretJson" },
  },
  {
    resource: "account", operation: "syncAccount", label: "Synchronize an Account",
    method: "POST", path: "/accounts/{account_id}/sync",
  },

  {
    resource: "scope", operation: "deleteScope", label: "Delete a Scope",
    method: "DELETE", path: "/scopes/{scope_id}",
    query: { revoke_mcp_access: "boolean" },
  },

  {
    resource: "webhook", operation: "listWebhookConversations", label: "List Webhook Conversations",
    method: "GET", path: "/webhooks/conversations/",
    required: ["endpoint_id"],
    query: {
      endpoint_id: "string",
      event_id: "string",
      account_id: "string",
      event_type: "string",
      status: ["success", "failed"],
      created_after: "string",
      created_before: "string",
      offset: "string",
      limit: "string",
    },
  },
  {
    resource: "webhook", operation: "createWebhookEndpoint", label: "Create a Webhook Endpoint",
    method: "POST", path: "/webhooks/endpoints/",
    required: ["trigger_events", "url"],
    body: { account_scope_id: "string", trigger_events: "array", account_ids: "array", url: "string", description: "string" },
  },
  {
    resource: "webhook", operation: "listWebhookEndpoints", label: "List Webhook Endpoints",
    method: "GET", path: "/webhooks/endpoints/",
    query: { account_scope_id: "string", offset: "string", limit: "string" },
  },
  {
    resource: "webhook", operation: "updateWebhookEndpoint", label: "Update a Webhook Endpoint",
    method: "PATCH", path: "/webhooks/endpoints/{id}",
    body: { trigger_events: "array", expected_account_ids: "array", account_ids: "array", url: "string", description: "string", enabled: "boolean" },
  },
  {
    resource: "webhook", operation: "replayWebhookEvent", label: "Replay a Webhook Event",
    method: "POST", path: "/webhooks/events/{id}/replay",
    query: { endpoint_id: "string" },
  },
];
