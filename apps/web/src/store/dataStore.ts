import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { 
  Assignment, 
  Group, 
  NewsItem, 
  ChatMessage, 
  Submission,
  User,
  DashboardStats 
} from '@/types';

interface DataState {
  // Data
  assignments: Assignment[];
  groups: Group[];
  news: NewsItem[];
  messages: ChatMessage[];
  submissions: Submission[];
  users: User[];
  
  // Actions
  addAssignment: (assignment: Assignment) => void;
  updateAssignment: (id: string, assignment: Partial<Assignment>) => void;
  deleteAssignment: (id: string) => void;
  addMessage: (message: ChatMessage) => void;
  addSubmission: (submission: Submission) => void;
  gradeSubmission: (id: string, score: number) => Submission | undefined;
  addNews: (newsItem: NewsItem) => void;
  deleteNews: (id: string) => void;
  getStats: () => DashboardStats;
}


const mockAssignments: Assignment[] = [];

// Classes live in schoolStore; this list is kept in sync from there.
const mockGroups: Group[] = [];

const mockNews: NewsItem[] = [];

const mockMessages: ChatMessage[] = [];

const mockSubmissions: Submission[] = [];

// Accounts live in accountStore; this list is kept in sync from there.
const mockUsers: User[] = [];

export const useDataStore = create<DataState>()(persist((set, get) => ({
  assignments: mockAssignments,
  groups: mockGroups,
  news: mockNews,
  messages: mockMessages,
  submissions: mockSubmissions,
  users: mockUsers,

  addAssignment: (assignment) => {
    set((state) => ({
      assignments: [assignment, ...state.assignments]
    }));
  },

  updateAssignment: (id, updatedAssignment) => {
    set((state) => ({
      assignments: state.assignments.map(a => 
        a.id === id ? { ...a, ...updatedAssignment } : a
      )
    }));
  },

  deleteAssignment: (id) => {
    set((state) => ({
      assignments: state.assignments.filter(a => a.id !== id)
    }));
  },

  addMessage: (message) => {
    set((state) => ({
      messages: [...state.messages, message]
    }));
  },

  addSubmission: (submission) => {
    set((state) => ({
      submissions: [submission, ...state.submissions]
    }));
  },

  gradeSubmission: (id, score) => {
    const value = Math.min(100, Math.max(0, Math.round(score)));
    let graded: Submission | undefined;
    set((state) => ({
      submissions: state.submissions.map(sub => {
        if (sub.id !== id) return sub;
        graded = { ...sub, score: value, status: 'graded' };
        return graded;
      })
    }));
    return graded;
  },

  addNews: (newsItem) => {
    set((state) => ({
      news: [newsItem, ...state.news]
    }));
  },

  deleteNews: (id) => {
    set((state) => ({
      news: state.news.filter(n => n.id !== id)
    }));
  },

  getStats: () => {
    const state = get();
    return {
      totalStudents: state.users.filter(u => u.role === 'student').length,
      totalTeachers: state.users.filter(u => u.role === 'teacher').length,
      totalGroups: state.groups.length,
      totalAssignments: state.assignments.length,
      pendingSubmissions: state.submissions.filter(s => s.status === 'pending').length
    };
  }
}), {
  // Users and classes are kept in sync from the account and school stores, so they are not saved here.
  name: 'cmind-data-v1',
  partialize: (s) => ({ assignments: s.assignments, news: s.news, messages: s.messages, submissions: s.submissions }),
}));
