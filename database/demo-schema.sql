CREATE SCHEMA querymind_demo;
CREATE TABLE querymind_demo.departments (id serial PRIMARY KEY,name text NOT NULL UNIQUE,location text);
CREATE TABLE querymind_demo.employees (id serial PRIMARY KEY,name text NOT NULL,department text REFERENCES querymind_demo.departments(name),salary numeric(10,2),hire_date date);
CREATE TABLE querymind_demo.projects (id serial PRIMARY KEY,name text NOT NULL,description text,start_date date,end_date date,status text);
INSERT INTO querymind_demo.departments (name,location) VALUES ('Engineering','San Francisco'),('Sales','New York'),('Marketing','Boston'),('HR','Chicago');
INSERT INTO querymind_demo.employees (name,department,salary,hire_date) VALUES ('John Doe','Engineering',95000,'2020-01-15'),('Jane Smith','Sales',75000,'2019-03-20'),('Bob Johnson','Engineering',105000,'2018-06-10'),('Alice Williams','Marketing',65000,'2021-02-01'),('Charlie Brown','Sales',72000,'2020-09-15'),('Diana Prince','Engineering',98000,'2019-11-05');
INSERT INTO querymind_demo.projects (name,description,start_date,end_date,status) VALUES ('Project Alpha','Main product development','2023-01-01','2024-12-31','In Progress'),('Project Beta','New feature development','2023-06-01','2024-06-30','Completed'),('Project Gamma','Infrastructure upgrade','2024-01-01','2024-12-31','In Progress');
CREATE VIEW querymind_demo.employee_departments AS SELECT e.id,e.name,e.department,e.salary,e.hire_date,d.location FROM querymind_demo.employees e JOIN querymind_demo.departments d ON e.department=d.name;
