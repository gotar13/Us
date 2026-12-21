export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type SupportMode = 'vent' | 'solve' | 'distract' | 'none'
export type PartnerRequestStatus = 'pending' | 'accepted' | 'declined' | 'cancelled'
export type PingType = 'thinking_of_you' | 'good_morning' | 'good_night'
export type MilestoneKind = 'countdown' | 'milestone'
export type MilestoneCategory = 'reunion' | 'anniversary' | 'trip' | 'first' | 'moment'
export type PlaceStatus = 'visited' | 'dream' | 'home'
export type GameSessionStatus = 'active' | 'completed' | 'archived'
export type WatchSwipeDecision = 'yes' | 'no' | 'super'
export type RouletteStatus = 'pending' | 'done' | 'skipped'

export type Profile = {
  id: string
  username: string | null
  display_name: string
  avatar_url: string | null
  bio: string | null
  individual_mood: string | null
  individual_mood_note: string | null
  social_battery: number | null
  social_battery_label: string | null
  current_activity: string | null
  need_right_now: string | null
  love_language: string | null
  birthday: string | null
  timezone: string
  city: string | null
  mood_status: string | null
  support_mode: SupportMode
  cool_down_until: string | null
  quiet_hours_start: string | null
  quiet_hours_end: string | null
  couple_id: string | null
  status_updated_at: string | null
  updated_at: string
}

export type Couple = {
  id: string
  invite_code: string
  couple_name: string | null
  anniversary_date: string | null
  next_reunion_at: string | null
  theme_preset: string
  couple_mood: string | null
  couple_mood_note: string | null
  couple_mood_updated_by: string | null
  couple_mood_updated_at: string | null
  calendar_token?: string | null
  media_encryption_key?: string | null
  created_at: string
}

export type PartnerRequest = {
  id: string
  sender_id: string
  receiver_id: string
  status: PartnerRequestStatus
  created_at: string
}

export type PartnerRequestWithProfiles = PartnerRequest & {
  sender_username: string | null
  sender_display_name: string
  sender_avatar_url: string | null
  receiver_username: string | null
  receiver_display_name: string
  receiver_avatar_url: string | null
}

export type Ping = {
  id: string
  couple_id: string
  sender_id: string
  type: PingType
  message: string | null
  created_at: string
}

export type Milestone = {
  id: string
  couple_id: string
  created_by: string
  title: string
  target_date: string
  kind: MilestoneKind
  category: MilestoneCategory
  note: string | null
  is_recurring: boolean
  created_at: string
}

export type Polaroid = {
  id: string
  couple_id: string
  created_by: string
  storage_path: string
  caption: string
  taken_on: string | null
  location_label: string | null
  tilt: number
  is_favorite: boolean
  is_encrypted?: boolean
  created_at: string
}

export type MemoryPlace = {
  id: string
  couple_id: string
  created_by: string
  name: string
  city_country: string | null
  latitude: number
  longitude: number
  status: PlaceStatus
  visited_on: string | null
  story: string | null
  created_at: string
}

export type InsideJoke = {
  id: string
  couple_id: string
  created_by: string
  phrase: string
  backstory: string | null
  context_tag: string | null
  happened_on: string | null
  created_at: string
}

export type TimeCapsule = {
  id: string
  couple_id: string
  created_by: string
  title: string
  message: string
  unlock_at: string
  opened_at: string | null
  created_at: string
}

export type PushSubscriptionRow = {
  id: string
  user_id: string
  endpoint: string
  p256dh: string
  auth: string
  device_label: string | null
  created_at: string
  updated_at: string
}

export type GameSession = {
  id: string
  couple_id: string
  game_type: string
  status: GameSessionStatus
  current_turn_user_id: string | null
  state_json: Json
  winner_user_id: string | null
  created_at: string
  updated_at: string
}

export type KnowMeRound = {
  id: string
  couple_id: string
  question_id: string
  question_text: string
  category: string
  asked_by_user_id: string
  user1_answer: string | null
  user2_answer: string | null
  user1_guess: string | null
  user2_guess: string | null
  reactions_json: Json
  revealed_at: string | null
  created_at: string
}

export type WatchPartySwipe = {
  id: string
  couple_id: string
  user_id: string
  item_id: string
  decision: WatchSwipeDecision
  created_at: string
}

export type WatchPartyMatch = {
  id: string
  couple_id: string
  item_id: string
  watched: boolean
  matched_at: string
}

export type RouletteHistoryRow = {
  id: string
  couple_id: string
  activity_id: string
  activity_text: string
  category: string
  spun_by_user_id: string
  status: RouletteStatus
  created_at: string
}

export type RouletteCustomPick = {
  id: string
  couple_id: string
  text: string
  category: string
  tags: string[]
  created_by: string
  created_at: string
}

export interface Database {
  public: {
    Tables: {
      couples: {
        Row: Couple
        Insert: {
          id?: string
          invite_code: string
          couple_name?: string | null
          anniversary_date?: string | null
          next_reunion_at?: string | null
          theme_preset?: string
          couple_mood?: string | null
          couple_mood_note?: string | null
          couple_mood_updated_by?: string | null
          couple_mood_updated_at?: string | null
          calendar_token?: string
          media_encryption_key?: string
          created_at?: string
        }
        Update: Partial<Database['public']['Tables']['couples']['Insert']>
        Relationships: []
      }
      profiles: {
        Row: Profile
        Insert: {
          id: string
          username?: string | null
          display_name?: string
          avatar_url?: string | null
          bio?: string | null
          individual_mood?: string | null
          individual_mood_note?: string | null
          social_battery?: number | null
          social_battery_label?: string | null
          current_activity?: string | null
          need_right_now?: string | null
          love_language?: string | null
          birthday?: string | null
          timezone?: string
          city?: string | null
          mood_status?: string | null
          support_mode?: SupportMode
          cool_down_until?: string | null
          quiet_hours_start?: string | null
          quiet_hours_end?: string | null
          couple_id?: string | null
          status_updated_at?: string | null
          updated_at?: string
        }
        Update: Partial<Database['public']['Tables']['profiles']['Insert']>
        Relationships: []
      }
      partner_requests: {
        Row: PartnerRequest
        Insert: { id?: string; sender_id: string; receiver_id: string; status?: PartnerRequestStatus; created_at?: string }
        Update: Partial<Database['public']['Tables']['partner_requests']['Insert']>
        Relationships: []
      }
      pings: {
        Row: Ping
        Insert: { id?: string; couple_id: string; sender_id: string; type: PingType; message?: string | null; created_at?: string }
        Update: Partial<Database['public']['Tables']['pings']['Insert']>
        Relationships: []
      }
      milestones: {
        Row: Milestone
        Insert: { id?: string; couple_id: string; created_by: string; title: string; target_date: string; kind?: MilestoneKind; category?: MilestoneCategory; note?: string | null; is_recurring?: boolean; created_at?: string }
        Update: Partial<Database['public']['Tables']['milestones']['Insert']>
        Relationships: []
      }
      polaroids: {
        Row: Polaroid
        Insert: { id?: string; couple_id: string; created_by: string; storage_path: string; caption?: string; taken_on?: string | null; location_label?: string | null; tilt?: number; is_favorite?: boolean; is_encrypted?: boolean; created_at?: string }
        Update: Partial<Database['public']['Tables']['polaroids']['Insert']>
        Relationships: []
      }
      memory_places: {
        Row: MemoryPlace
        Insert: { id?: string; couple_id: string; created_by: string; name: string; city_country?: string | null; latitude: number; longitude: number; status?: PlaceStatus; visited_on?: string | null; story?: string | null; created_at?: string }
        Update: Partial<Database['public']['Tables']['memory_places']['Insert']>
        Relationships: []
      }
      inside_jokes: {
        Row: InsideJoke
        Insert: { id?: string; couple_id: string; created_by: string; phrase: string; backstory?: string | null; context_tag?: string | null; happened_on?: string | null; created_at?: string }
        Update: Partial<Database['public']['Tables']['inside_jokes']['Insert']>
        Relationships: []
      }
      time_capsules: {
        Row: TimeCapsule
        Insert: { id?: string; couple_id: string; created_by: string; title: string; message: string; unlock_at: string; opened_at?: string | null; created_at?: string }
        Update: Partial<Database['public']['Tables']['time_capsules']['Insert']>
        Relationships: []
      }
      push_subscriptions: {
        Row: PushSubscriptionRow
        Insert: { id?: string; user_id: string; endpoint: string; p256dh: string; auth: string; device_label?: string | null; created_at?: string; updated_at?: string }
        Update: Partial<Database['public']['Tables']['push_subscriptions']['Insert']>
        Relationships: []
      }
      game_sessions: {
        Row: GameSession
        Insert: { id?: string; couple_id: string; game_type: string; status?: GameSessionStatus; current_turn_user_id?: string | null; state_json?: Json; winner_user_id?: string | null; created_at?: string; updated_at?: string }
        Update: Partial<Database['public']['Tables']['game_sessions']['Insert']>
        Relationships: []
      }
      know_me_rounds: {
        Row: KnowMeRound
        Insert: { id?: string; couple_id: string; question_id: string; question_text: string; category: string; asked_by_user_id: string; user1_answer?: string | null; user2_answer?: string | null; user1_guess?: string | null; user2_guess?: string | null; reactions_json?: Json; revealed_at?: string | null; created_at?: string }
        Update: Partial<Database['public']['Tables']['know_me_rounds']['Insert']>
        Relationships: []
      }
      watch_party_swipes: {
        Row: WatchPartySwipe
        Insert: { id?: string; couple_id: string; user_id: string; item_id: string; decision: WatchSwipeDecision; created_at?: string }
        Update: Partial<Database['public']['Tables']['watch_party_swipes']['Insert']>
        Relationships: []
      }
      watch_party_matches: {
        Row: WatchPartyMatch
        Insert: { id?: string; couple_id: string; item_id: string; watched?: boolean; matched_at?: string }
        Update: Partial<Database['public']['Tables']['watch_party_matches']['Insert']>
        Relationships: []
      }
      roulette_history: {
        Row: RouletteHistoryRow
        Insert: { id?: string; couple_id: string; activity_id: string; activity_text: string; category: string; spun_by_user_id: string; status?: RouletteStatus; created_at?: string }
        Update: Partial<Database['public']['Tables']['roulette_history']['Insert']>
        Relationships: []
      }
      roulette_custom_picks: {
        Row: RouletteCustomPick
        Insert: { id?: string; couple_id: string; text: string; category: string; tags?: string[]; created_by: string; created_at?: string }
        Update: Partial<Database['public']['Tables']['roulette_custom_picks']['Insert']>
        Relationships: []
      }
      keep_alive: {
        Row: { id: number; pinged_at: string }
        Insert: { id?: never; pinged_at?: string }
        Update: { pinged_at?: string }
        Relationships: []
      }
    }
    Views: Record<string, never>
    Functions: {
      accept_partner_request: { Args: { request_id: string }; Returns: string }
      cancel_empty_couple_space: { Args: {}; Returns: undefined }
      create_couple_space: { Args: {}; Returns: string }
      current_user_couple_id: { Args: {}; Returns: string | null }
      get_calendar_feed: { Args: { feed_token: string }; Returns: Json }
      join_couple_by_code: { Args: { code: string }; Returns: string }
      list_partner_requests: { Args: {}; Returns: PartnerRequestWithProfiles[] }
      open_time_capsule: { Args: { capsule_id: string }; Returns: TimeCapsule }
      regenerate_calendar_token: { Args: {}; Returns: string }
      search_profiles: { Args: { search_term: string }; Returns: Array<Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_url'>> }
      search_users_by_username: { Args: { search_term: string }; Returns: Array<Pick<Profile, 'id' | 'username' | 'display_name' | 'avatar_url'>> }
      send_partner_request: { Args: { receiver_id: string }; Returns: string }
      unpair_couple: { Args: {}; Returns: undefined }
    }
    Enums: {
      support_mode: SupportMode
      partner_request_status: PartnerRequestStatus
      ping_type: PingType
      milestone_kind: MilestoneKind
      milestone_category: MilestoneCategory
      place_status: PlaceStatus
      game_session_status: GameSessionStatus
      watch_swipe_decision: WatchSwipeDecision
      roulette_status: RouletteStatus
    }
    CompositeTypes: Record<string, never>
  }
}
