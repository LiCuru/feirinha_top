-- Migration: Drop phone_numbers table
-- This removes the phone number verification table from the database

DROP TABLE IF EXISTS phone_numbers CASCADE;
