-- Create database
CREATE DATABASE sqlmind_db;

-- Connect to the database
\c sqlmind_db;

-- Create employees table
CREATE TABLE employees (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  department VARCHAR(100),
  salary DECIMAL(10, 2),
  hire_date DATE,
  email VARCHAR(255) UNIQUE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create departments table
CREATE TABLE departments (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  location VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create projects table
CREATE TABLE projects (
  id SERIAL PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  start_date DATE,
  end_date DATE,
  status VARCHAR(50),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create sample data
INSERT INTO departments (name, location) VALUES
('Engineering', 'San Francisco'),
('Sales', 'New York'),
('Marketing', 'Boston'),
('HR', 'Chicago');

INSERT INTO employees (name, department, salary, hire_date, email) VALUES
('John Doe', 'Engineering', 95000, '2020-01-15', 'john.doe@company.com'),
('Jane Smith', 'Sales', 75000, '2019-03-20', 'jane.smith@company.com'),
('Bob Johnson', 'Engineering', 105000, '2018-06-10', 'bob.johnson@company.com'),
('Alice Williams', 'Marketing', 65000, '2021-02-01', 'alice.williams@company.com'),
('Charlie Brown', 'Sales', 72000, '2020-09-15', 'charlie.brown@company.com'),
('Diana Prince', 'Engineering', 98000, '2019-11-05', 'diana.prince@company.com');

INSERT INTO projects (name, description, start_date, end_date, status) VALUES
('Project Alpha', 'Main product development', '2023-01-01', '2024-12-31', 'In Progress'),
('Project Beta', 'New feature development', '2023-06-01', '2024-06-30', 'Completed'),
('Project Gamma', 'Infrastructure upgrade', '2024-01-01', '2024-12-31', 'In Progress');

-- Create indexes
CREATE INDEX idx_employees_salary ON employees(salary);
CREATE INDEX idx_employees_department ON employees(department);
CREATE INDEX idx_projects_status ON projects(status);
