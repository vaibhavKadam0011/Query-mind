# Contributing Guidelines

## How to Contribute

We welcome contributions! Here's how to get started:

### 1. Fork the Repository

```bash
git clone https://github.com/yourusername/SQL-NLP.git
cd SQL-NLP
```

### 2. Create a Feature Branch

```bash
git checkout -b feature/your-feature-name
```

### 3. Make Changes

- Follow the existing code style
- Add comments for complex logic
- Keep commits focused and descriptive

### 4. Test Your Changes

```bash
# Backend
cd backend
npm test

# Frontend
cd frontend
npm test
```

### 5. Submit a Pull Request

- Write a clear description
- Reference related issues
- Include before/after screenshots if UI changes

---

## Code Style

### JavaScript/Node.js
- Use 2-space indentation
- Use const/let (not var)
- Add JSDoc comments for functions

### React Components
- Use functional components with hooks
- Use meaningful prop names
- Extract reusable components

### CSS
- Use CSS variables for colors
- Mobile-first approach
- Follow BEM naming convention

---

## Reporting Issues

### Bug Report Template

```markdown
**Describe the bug**
A clear description of what the bug is.

**Steps to Reproduce**
1. Go to '...'
2. Click on '...'
3. See error

**Expected behavior**
What you expected to happen.

**Screenshots**
If applicable, add screenshots.

**Environment**
- OS: [e.g. macOS]
- Browser: [e.g. Chrome]
- Node.js version: [e.g. 16.x]
```

---

## Development Setup

```bash
# Install dependencies
npm install

# Start development servers
npm run dev

# Run tests
npm test

# Format code
npm run format
```

---

## License

By contributing, you agree that your contributions will be licensed under the MIT License.

---

**Thank you for contributing to SQLMind!**
