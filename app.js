const app = {
    CONST: {
        ADMIN_KEY: 'PRO2026'
    },
    state: {
        user: null,
        subjects: [],
        currentView: 'landing',
        activeSubject: null,
        activeLevel: null,
        tempRole: null,
        isSignupMode: false,
        editingQuestionId: null,
        quizProgress: null,
        timerInterval: null,
        isCloudLoaded: false
    },

    utils: {
        shuffle(array) {
            const arr = [...array];
            for (let i = arr.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [arr[i], arr[j]] = [arr[j], arr[i]];
            }
            return arr;
        }
    },

    async init() {
        if (!window.FB) {
            setTimeout(() => this.init(), 50);
            return;
        }

        this.setupCloudSync();

        if (this.state.user) {
            this.switchView('dashboard');
        } else {
            this.render();
        }
    },

    setupCloudSync() {
        if (!window.FB) return;
        const subjectsCol = window.FB.collection(window.FB.db, "subjects");

        window.FB.onSnapshot(subjectsCol, (snapshot) => {
            const subjects = [];
            snapshot.forEach((doc) => {
                subjects.push({ ...doc.data(), id: doc.id });
            });

            this.state.subjects = subjects;
            this.state.isCloudLoaded = true;
            this.render();
        });
    },

    async save() {
        if (!window.FB || !this.state.user) return;
        try {
            const userRef = window.FB.doc(window.FB.db, "users", this.state.user.key);
            await window.FB.setDoc(userRef, {
                name: this.state.user.name,
                role: this.state.user.role,
                progress: this.state.user.progress || {}
            }, { merge: true });
        } catch (e) {
            console.error("Local Save Error:", e);
        }
    },

    async saveSubject(subject) {
        if (!window.FB) return;
        try {
            const id = String(subject.id);
            await window.FB.setDoc(window.FB.doc(window.FB.db, "subjects", id), subject);
        } catch (e) {
            console.error("Local Save Error:", e);
        }
    },

    showAuth(role) {
        this.state.tempRole = role;
        this.state.isSignupMode = false;

        const authTitle = document.getElementById('auth-title');
        const teacherFields = document.getElementById('teacher-fields');
        const studentFields = document.getElementById('student-fields');
        const signupHint = document.getElementById('signup-hint');
        const loginHint = document.getElementById('login-hint');
        const authBtn = document.getElementById('auth-btn');
        const teacherSignupFields = document.getElementById('teacher-signup-fields');

        authTitle.innerText = `${role.charAt(0).toUpperCase() + role.slice(1)} Entry`;

        if (role === 'teacher') {
            teacherFields.classList.remove('hidden');
            studentFields.classList.add('hidden');
            signupHint.classList.remove('hidden');
            loginHint.classList.add('hidden');
            teacherSignupFields.classList.add('hidden');
            authBtn.innerText = 'Sign In';
        } else {
            teacherFields.classList.add('hidden');
            studentFields.classList.remove('hidden');
            authBtn.innerText = 'Enter';
        }

        this.switchView('auth');
    },

    toggleTeacherSignup(isSignup) {
        this.state.isSignupMode = isSignup;
        document.getElementById('auth-title').innerText = isSignup ? 'Teacher Sign Up' : 'Teacher Login';
        document.getElementById('auth-btn').innerText = isSignup ? 'Create Account' : 'Sign In';
        document.getElementById('signup-hint').classList.toggle('hidden', isSignup);
        document.getElementById('login-hint').classList.toggle('hidden', !isSignup);
        document.getElementById('teacher-signup-fields').classList.toggle('hidden', !isSignup);
    },

    async login() {
        const btn = document.getElementById('auth-btn');
        const originalBtnText = btn.innerText;
        btn.disabled = true;
        btn.innerText = 'Processing...';

        try {
            let key, actualName;
            const tempRole = this.state.tempRole;

            if (tempRole === 'teacher') {
                const username = document.getElementById('auth-username').value.trim();
                const pass = document.getElementById('auth-password').value.trim();

                if (!username || !pass) throw new Error('Enter username and password');

                const teacherRef = window.FB.doc(window.FB.db, "teachers", username);
                const teacherSnap = await window.FB.getDoc(teacherRef);

                if (this.state.isSignupMode) {
                    const signupName = document.getElementById('auth-teacher-name').value.trim();
                    const secret = document.getElementById('auth-teacher-key').value.trim();

                    if (!signupName) throw new Error('Please enter your full name');
                    if (secret !== this.CONST.ADMIN_KEY) throw new Error('Invalid Teacher Secret Key');
                    if (teacherSnap.exists()) throw new Error('Username already exists');

                    await window.FB.setDoc(teacherRef, { username, password: pass, name: signupName });
                    alert('Account created! Please login now.');
                    this.toggleTeacherSignup(false);
                    return;
                } else {
                    if (!teacherSnap.exists() || teacherSnap.data().password !== pass) {
                        throw new Error('Invalid username or password');
                    }
                    actualName = teacherSnap.data().name;
                    key = `teacher_${username}`;
                }
            } else {
                const studentName = document.getElementById('auth-name').value.trim();
                if (!studentName) throw new Error('Please enter your name');
                actualName = studentName;
                key = `student_${actualName.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
            }

            let profileData = { progress: {} };
            const userRef = window.FB.doc(window.FB.db, "users", key);
            const userSnap = await window.FB.getDoc(userRef);

            if (userSnap.exists()) {
                profileData = userSnap.data();
            } else {
                await window.FB.setDoc(userRef, { name: actualName, role: tempRole, progress: {} });
            }

            this.state.user = {
                name: actualName,
                key: key,
                role: tempRole,
                progress: profileData.progress || {}
            };

            this.switchView('dashboard');
        } catch (e) {
            alert(e.message);
        } finally {
            btn.disabled = false;
            btn.innerText = originalBtnText;
        }
    },

    logout() {
        this.state.user = null;
        this.switchView('landing');
    },

    switchView(view) {
        this.state.currentView = view;
        document.querySelectorAll('#app > div').forEach(div => {
            div.classList.add('hidden');
        });
        const targetView = document.getElementById(`${view}-view`);
        if (targetView) targetView.classList.remove('hidden');
        this.render();
    },

    render() {
        if (this.state.currentView === 'dashboard') {
            this.renderDashboard();
        }
    },

    renderDashboard() {
        const container = document.getElementById('dashboard-content');
        const roleBadge = document.getElementById('user-role-badge');
        const greeting = document.getElementById('user-greeting');

        if (!this.state.user) return this.switchView('landing');

        roleBadge.innerText = this.state.user.role;
        roleBadge.className = `badge ${this.state.user.role === 'teacher' ? 'badge-primary' : 'badge-secondary'}`;
        greeting.innerText = `Welcome, ${this.state.user.name}`;

        if (this.state.user.role === 'teacher') {
            this.renderTeacherDashboard(container);
        } else {
            this.renderStudentDashboard(container);
        }
    },

    renderTeacherDashboard(container) {
        container.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 3rem;">
                <h2 class="gradient-text" style="font-size: 2.2rem;">My Subjects</h2>
                <div style="display: flex; gap: 12px;">
                    <button class="btn btn-secondary" onclick="app.openModal('importSubject')">Import File</button>
                    <button class="btn btn-primary" onclick="app.openModal('addSubject')">+ New Subject</button>
                </div>
            </div>
            <div class="grid">
                ${this.state.subjects.map(s => `
                    <div class="card glass-card fade-in" onclick="app.viewSubjectDetails('${s.id}')">
                        <div class="card-title">${s.name}</div>
                        <div class="card-meta">${s.levels ? s.levels.length : 0} Professional Modules</div>
                        <div style="display: flex; gap: 10px; margin-top: 2rem;">
                            <button class="btn btn-secondary" style="flex: 1; font-size: 0.8rem; padding: 10px;" onclick="event.stopPropagation(); app.openModal('editSubject', '${s.id}')">Rename</button>
                            <button class="btn btn-secondary" style="padding: 10px;" onclick="event.stopPropagation(); app.exportSubject('${s.id}')">Export</button>
                            <button class="btn btn-danger" style="padding: 10px;" onclick="event.stopPropagation(); app.deleteSubject('${s.id}')">Delete</button>
                        </div>
                    </div>
                `).join('')}
            </div>
        `;
    },

    renderStudentDashboard(container) {
        container.innerHTML = `
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 3rem;">
                <h2 class="gradient-text" style="font-size: 2.2rem;">My Courses</h2>
                <button class="btn btn-secondary" onclick="app.openModal('importSubject')">Join from File</button>
            </div>
            <div class="grid">
                ${this.state.subjects.map(s => {
            const completedLevels = (this.state.user.progress[s.id] || []).length;
            const totalLevels = s.levels ? s.levels.length : 0;
            const percent = totalLevels > 0 ? (completedLevels / totalLevels) * 100 : 0;
            const isFullyMastered = totalLevels > 0 && completedLevels === totalLevels;

            return `
                        <div class="card glass-card fade-in" onclick="app.viewStudentSubject('${s.id}')">
                            <div class="card-title">${s.name}</div>
                            <div style="margin: 1.5rem 0 1rem 0;">
                                <div class="progress-rail"><div class="progress-fill" style="width: ${percent}%"></div></div>
                                <div style="display: flex; justify-content: space-between; margin-top: 0.5rem;">
                                    <span style="font-size: 0.75rem; color: var(--text-dim);">${completedLevels} / ${totalLevels} Modules</span>
                                    <span style="font-size: 0.75rem; color: var(--primary); font-weight: 700;">${Math.round(percent)}%</span>
                                </div>
                            </div>
                            ${isFullyMastered ? `
                                <button class="btn btn-primary" style="width: 100%; margin-top: 1rem; padding: 10px;" onclick="event.stopPropagation(); app.viewCertificate('${s.id}')">
                                    🏆 View Professional Certificate
                                </button>
                            ` : ''}
                        </div>
                    `}).join('')}
            </div>
        `;
    },

    viewSubjectDetails(id) {
        const subject = this.state.subjects.find(s => s.id === id);
        this.state.activeSubject = subject;
        const container = document.getElementById('dashboard-content');
        container.innerHTML = `
            <div style="margin-bottom: 2rem;">
                <button class="btn btn-secondary" onclick="app.renderDashboard()" style="margin-bottom: 1rem;">&larr; Back</button>
                <div style="display: flex; justify-content: space-between; align-items: center;">
                    <h2>${subject.name} - Modules</h2>
                    <button class="btn btn-primary" onclick="app.exportSubject('${subject.id}')">Save as File</button>
                </div>
            </div>
            <div class="grid">
                ${subject.levels.map(l => `
                    <div class="card glass-card" onclick="app.manageLevel('${l.id}')">
                        <div class="card-title">${l.name}</div>
                        <div class="card-meta">
                            ${l.questions.length} / ${l.requiredCount || 5} Questions | ${l.timeLimit || 30}s
                        </div>
                        <div style="display: flex; gap: 8px; margin-top: 1rem;">
                            <button class="btn btn-secondary" style="flex: 1; padding: 8px; font-size: 0.75rem;" onclick="event.stopPropagation(); app.openModal('editLevel', '${l.id}')">Settings</button>
                            <button class="btn btn-danger" style="padding: 8px; font-size: 0.75rem;" onclick="event.stopPropagation(); app.deleteLevel('${l.id}')">Delete</button>
                        </div>
                    </div>
                `).join('')}
                <div class="card glass-card" style="border: 2px dashed var(--glass-border); display: flex; align-items: center; justify-content: center; min-height: 150px; cursor: pointer;" onclick="app.addLevel()">
                    <span style="font-size: 1.5rem; color: var(--text-dim);">+ New Module</span>
                </div>
            </div>
        `;
    },

    async addLevel() {
        if (!this.state.activeSubject) return;
        const nextId = this.state.activeSubject.levels.length + 1;
        const newLevel = { id: Date.now().toString(), name: `Module ${nextId}`, questions: [], requiredCount: 5, timeLimit: 30, shuffle: true };
        this.state.activeSubject.levels.push(newLevel);
        await this.saveSubject(this.state.activeSubject);
        this.viewSubjectDetails(this.state.activeSubject.id);
    },

    viewStudentSubject(id) {
        const subject = this.state.subjects.find(s => s.id === id);
        if (!subject) return this.renderDashboard();
        this.state.activeSubject = subject;
        const container = document.getElementById('dashboard-content');

        container.innerHTML = `
            <div style="margin-bottom: 2rem;">
                <button class="btn btn-secondary" onclick="app.renderDashboard()" style="margin-bottom: 1rem;">&larr; Back</button>
                <h2>${subject.name} - Modules</h2>
            </div>
            <div class="grid">
                ${subject.levels.map((l, index) => {
            const isUnlocked = index === 0 || (this.state.user.progress[subject.id] || []).includes(subject.levels[index - 1].id);
            const isMastered = (this.state.user.progress[subject.id] || []).includes(l.id);
            const hasEnoughQuestions = l.questions.length >= (l.requiredCount || 5);

            return `
                        <div class="card glass-card ${!isUnlocked || !hasEnoughQuestions ? 'locked' : ''}" 
                             style="${!isUnlocked || !hasEnoughQuestions ? 'opacity: 0.5; cursor: not-allowed;' : ''}" 
                             onclick="${isUnlocked && hasEnoughQuestions ? `app.startQuiz('${l.id}')` : ''}">
                            <div class="card-title">${l.name} ${isMastered ? '✓' : ''}</div>
                            <div class="card-meta">
                                ${!isUnlocked ? 'Locked' : (isMastered ? 'Mastered' : (!hasEnoughQuestions ? 'Module Under Construction' : 'Unlocked'))}
                            </div>
                        </div>
                    `}).join('')}
            </div>
        `;
    },

    manageLevel(levelId) {
        const level = this.state.activeLevel = this.state.activeSubject.levels.find(l => l.id === levelId);
        const container = document.getElementById('dashboard-content');

        container.innerHTML = `
            <div style="margin-bottom: 2rem;">
                <button class="btn btn-secondary" onclick="app.viewSubjectDetails('${this.state.activeSubject.id}')" style="margin-bottom: 1rem;">&larr; Back</button>
                <div style="display: flex; justify-content: space-between; align-items: center;">
                    <div>
                        <h2>${level.name} - Questions</h2>
                        <p style="color:var(--text-dim)">Req: ${level.requiredCount || 5} | Time: ${level.timeLimit || 30}s</p>
                    </div>
                    <div style="display: flex; gap: 10px;">
                        <button class="btn btn-secondary" onclick="app.openModal('bulkImport')">Bulk Import</button>
                        <button class="btn btn-primary" onclick="app.openModal('addQuestion')">Add Question</button>
                    </div>
                </div>
            </div>
            <div class="grid">
                ${level.questions.map(q => `
                    <div class="card glass-card">
                        <div class="card-title">${q.text.substring(0, 50)}...</div>
                        <div style="display: flex; gap: 8px; margin-top: 1rem;">
                            <button class="btn btn-secondary" style="flex:1; padding:8px; font-size:0.75rem;" onclick="app.editQuestion('${q.id}')">Edit</button>
                            <button class="btn btn-danger" style="padding:8px; font-size:0.75rem;" onclick="app.deleteQuestion('${q.id}')">Delete</button>
                        </div>
                    </div>
                `).join('')}
            </div>
        `;
    },

    async deleteSubject(id) {
        if (!confirm('Delete this subject permanently?')) return;
        await window.FB.deleteDoc(window.FB.doc(window.FB.db, "subjects", id));
        this.renderDashboard();
    },

    async deleteLevel(id) {
        if (!confirm('Delete this module?')) return;
        this.state.activeSubject.levels = this.state.activeSubject.levels.filter(l => l.id !== id);
        await this.saveSubject(this.state.activeSubject);
        this.viewSubjectDetails(this.state.activeSubject.id);
    },

    async deleteQuestion(id) {
        this.state.activeLevel.questions = this.state.activeLevel.questions.filter(q => q.id !== id);
        await this.saveSubject(this.state.activeSubject);
        this.manageLevel(this.state.activeLevel.id);
    },

    openModal(type, data = null) {
        const modal = document.getElementById('modal-backdrop');
        const content = document.getElementById('modal-content');
        modal.classList.remove('hidden');

        if (type === 'addSubject') {
            content.innerHTML = `
                <h3>New Subject</h3>
                <div class="form-group"><label>Subject Name</label><input type="text" id="new-subject-name"></div>
                <button class="btn btn-primary" onclick="app.createSubject()">Create</button>
            `;
        } else if (type === 'editSubject') {
            content.innerHTML = `
                <h3>Rename Subject</h3>
                <div class="form-group"><label>Subject Name</label><input type="text" id="edit-subject-name" value="${this.state.activeSubject.name}"></div>
                <button class="btn btn-primary" onclick="app.saveSubjectSettings()">Save</button>
            `;
        } else if (type === 'editLevel') {
            const level = this.state.activeSubject.levels.find(l => l.id === data);
            content.innerHTML = `
                <h3>Module Settings: ${level.name}</h3>
                <div class="form-group"><label>Module Name</label><input type="text" id="edit-level-name" value="${level.name}"></div>
                <div class="form-group"><label>Required Question Count</label><input type="number" id="edit-level-count" value="${level.requiredCount || 5}"></div>
                <div class="form-group"><label>Time per Question (seconds)</label><input type="number" id="edit-level-time" value="${level.timeLimit || 30}"></div>
                <button class="btn btn-primary" onclick="app.saveLevelSettings('${level.id}')">Save Settings</button>
            `;
        } else if (type === 'bulkImport') {
            content.innerHTML = `
                <h3>Bulk Import Questions</h3>
                <p style="font-size:0.8rem; color:var(--text-dim); margin-bottom:1rem;">Format: Question | Opt1, Opt2, Opt3 | Correct Answer</p>
                <div class="form-group"><textarea id="bulk-data" rows="10" placeholder="Example: 2+2? | 3, 4, 5 | 4"></textarea></div>
                <button class="btn btn-primary" style="width:100%" onclick="app.saveBulkQuestions()">Import All</button>
            `;
        } else if (type === 'importSubject') {
            content.innerHTML = `
                <h3>Join Subject from File</h3>
                <div class="form-group" style="text-align:center; padding:2rem; border:2px dashed var(--glass-border); border-radius:16px;">
                    <label style="display:block; margin-bottom:1.5rem;">Select a .quiz file to begin</label>
                    <input type="file" id="import-file-input" accept=".quiz" style="display:none;" onchange="app.handleFileSelect(this)">
                    <button class="btn btn-secondary" onclick="document.getElementById('import-file-input').click()">Choose File</button>
                    <p id="file-name-display" style="margin-top:1rem; color:var(--primary); font-weight:700;"></p>
                </div>
                <button class="btn btn-primary" style="width:100%; margin-top:1rem;" onclick="app.execImportFile()">Import Subject</button>
            `;
        } else if (type === 'shareResult') {
            // Deprecated, using direct download now
        } else if (type === 'addQuestion' || type === 'editQuestion') {
            const isEdit = type === 'editQuestion';
            const q = isEdit ? this.state.activeLevel.questions.find(q => q.id === data) : { type: 'mcq', text: '', options: [], correct: '' };
            this.state.editingQuestionId = isEdit ? q.id : null;
            content.innerHTML = `
                <h3>${isEdit ? 'Edit' : 'Add'} Question</h3>
                <div class="form-group"><label>Question Text</label><textarea id="q-text">${q.text}</textarea></div>
                <div class="form-group"><label>Options (Comma separated)</label><input type="text" id="q-options" value="${q.options.join(',')}"></div>
                <div class="form-group"><label>Correct Answer</label><input type="text" id="q-correct" value="${q.correct}"></div>
                <button class="btn btn-primary" onclick="app.saveQuestion()">Save</button>
            `;
        }
    },

    async saveSubjectSettings() {
        const name = document.getElementById('edit-subject-name').value.trim();
        if (!name) return;
        this.state.activeSubject.name = name;
        await this.saveSubject(this.state.activeSubject);
        this.closeModal();
    },

    async saveLevelSettings(levelId) {
        const level = this.state.activeSubject.levels.find(l => l.id === levelId);
        const name = document.getElementById('edit-level-name').value.trim();
        const count = parseInt(document.getElementById('edit-level-count').value);
        const time = parseInt(document.getElementById('edit-level-time').value);

        if (!name || isNaN(count) || isNaN(time)) return;
        level.name = name;
        level.requiredCount = count;
        level.timeLimit = time;

        await this.saveSubject(this.state.activeSubject);
        this.closeModal();
        this.viewSubjectDetails(this.state.activeSubject.id);
    },

    async saveBulkQuestions() {
        const data = document.getElementById('bulk-data').value.trim();
        if (!data) return;

        const lines = data.split('\n');
        let count = 0;
        lines.forEach(line => {
            const parts = line.split('|').map(p => p.trim());
            if (parts.length === 3) {
                const [text, opts, correct] = parts;
                const options = opts.split(',').map(o => o.trim());
                this.state.activeLevel.questions.push({ id: (Date.now() + count++).toString(), type: 'mcq', text, options, correct });
            }
        });

        await this.saveSubject(this.state.activeSubject);
        this.closeModal();
        this.manageLevel(this.state.activeLevel.id);
    },

    async createSubject() {
        const name = document.getElementById('new-subject-name').value.trim();
        if (!name) return;
        const newSub = { id: Date.now().toString(), name, levels: [] };
        await this.saveSubject(newSub);
        this.closeModal();
    },

    handleFileSelect(input) {
        const display = document.getElementById('file-name-display');
        if (input.files && input.files[0]) {
            display.innerText = `Selected: ${input.files[0].name}`;
        }
    },

    async execImportFile() {
        const input = document.getElementById('import-file-input');
        if (!input.files || !input.files[0]) return alert('Please select a file first!');

        const file = input.files[0];
        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                const imported = JSON.parse(e.target.result);
                imported.id = Date.now().toString(); // New unique ID for local storage
                await this.saveSubject(imported);
                this.closeModal();
                alert('Subject imported successfully!');
                this.renderDashboard();
            } catch (err) {
                alert('Error: Invalid .quiz file!');
            }
        };
        reader.readAsText(file);
    },

    exportSubject(id) {
        const subject = this.state.subjects.find(s => s.id === id);
        const data = JSON.stringify(subject, null, 2);
        const blob = new Blob([data], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${subject.name.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.quiz`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    },

    copyShareCode() {
        document.getElementById('share-code-output').select();
        document.execCommand('copy');
        alert('Code copied!');
    },

    async saveQuestion() {
        const text = document.getElementById('q-text').value.trim();
        const options = document.getElementById('q-options').value.split(',').map(o => o.trim());
        const correct = document.getElementById('q-correct').value.trim();

        if (this.state.editingQuestionId) {
            const idx = this.state.activeLevel.questions.findIndex(q => q.id === this.state.editingQuestionId);
            this.state.activeLevel.questions[idx] = { id: this.state.editingQuestionId, type: 'mcq', text, options, correct };
        } else {
            this.state.activeLevel.questions.push({ id: Date.now().toString(), type: 'mcq', text, options, correct });
        }
        await this.saveSubject(this.state.activeSubject);
        this.closeModal();
        this.manageLevel(this.state.activeLevel.id);
    },

    closeModal() { document.getElementById('modal-backdrop').classList.add('hidden'); },

    startQuiz(levelId) {
        const level = this.state.activeLevel = this.state.activeSubject.levels.find(l => l.id === levelId);
        const requiredCount = level.requiredCount || 5;
        if (level.questions.length < requiredCount) return alert(`Module not ready. Needs ${requiredCount} questions.`);

        this.state.quizProgress = {
            currentIdx: 0,
            score: 0,
            selectedOption: null,
            questions: this.utils.shuffle(level.questions).slice(0, requiredCount),
            timeLeft: level.timeLimit || 30
        };

        this.renderQuiz();
    },

    renderQuiz() {
        const q = this.state.quizProgress.questions[this.state.quizProgress.currentIdx];
        const container = document.getElementById('dashboard-content');

        // Timer Logic
        clearInterval(this.state.timerInterval);
        this.state.quizProgress.timeLeft = this.state.activeLevel.timeLimit || 30;

        this.state.timerInterval = setInterval(() => {
            this.state.quizProgress.timeLeft--;
            const timerEl = document.getElementById('quiz-timer');
            if (timerEl) {
                timerEl.innerText = `${this.state.quizProgress.timeLeft}s`;
                if (this.state.quizProgress.timeLeft <= 5) {
                    timerEl.classList.add('timer-warning');
                }
            }
            if (this.state.quizProgress.timeLeft <= 0) {
                clearInterval(this.state.timerInterval);
                this.submitAnswer(this.state.quizProgress.selectedOption);
            }
        }, 1000);

        container.innerHTML = `
            <div class="quiz-container fade-in">
                <div style="display:flex; justify-content:space-between; align-items: center; margin-bottom:2rem;">
                    <div>
                        <span style="display:block; font-size: 0.8rem; color: var(--text-dim);">Progress</span>
                        <span style="font-weight: 800; font-size: 1.2rem;">${this.state.quizProgress.currentIdx + 1} / ${this.state.quizProgress.questions.length}</span>
                    </div>
                    <div id="quiz-timer" class="timer-chip">${this.state.quizProgress.timeLeft}s</div>
                </div>
                <div class="question-box glass-card" style="padding:2.5rem; margin-bottom:2rem;">
                    <h2 style="line-height: 1.4; margin-bottom: 2rem;">${q.text}</h2>
                    <div class="options-list">
                        ${q.options.map(o => `
                            <button class="option-btn" onclick="app.selectOption(this, '${o}')">${o}</button>
                        `).join('')}
                    </div>
                </div>
                <button class="btn btn-primary" style="width:100%; padding:1.2rem; font-size:1.1rem;" onclick="app.submitAnswer(app.state.quizProgress.selectedOption)">
                    Next Question &rarr;
                </button>
            </div>
        `;
    },

    selectOption(btn, ans) {
        document.querySelectorAll('.option-btn').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        this.state.quizProgress.selectedOption = ans;
    },

    async submitAnswer(ans) {
        clearInterval(this.state.timerInterval);
        const q = this.state.quizProgress.questions[this.state.quizProgress.currentIdx];

        if (ans && ans.trim() === q.correct.trim()) {
            this.state.quizProgress.score++;
        }

        if (this.state.quizProgress.currentIdx < this.state.quizProgress.questions.length - 1) {
            this.state.quizProgress.currentIdx++;
            this.state.quizProgress.selectedOption = null;
            this.renderQuiz();
        } else {
            this.finishQuiz();
        }
    },

    async finishQuiz() {
        const score = this.state.quizProgress.score;
        const total = this.state.quizProgress.questions.length;
        const passed = score === total;

        if (passed) {
            if (!this.state.user.progress[this.state.activeSubject.id]) this.state.user.progress[this.state.activeSubject.id] = [];
            if (!this.state.user.progress[this.state.activeSubject.id].includes(this.state.activeLevel.id)) {
                this.state.user.progress[this.state.activeSubject.id].push(this.state.activeLevel.id);
                this.save();
            }
        }

        const container = document.getElementById('dashboard-content');
        container.innerHTML = `
            <div class="auth-box glass-card fade-in" style="text-align:center; padding:4rem; margin: 0 auto; max-width: 500px;">
                <h1 style="font-size: 4rem; margin-bottom: 1rem; color: ${passed ? 'var(--success)' : 'var(--text-main)'}">${score}/${total}</h1>
                <h2 style="margin-bottom: 1rem;">${passed ? 'Performance: Elite' : 'Performance: Improving'}</h2>
                <p style="color: var(--text-dim); margin-bottom: 2rem;">
                    ${passed ? 'Mastery attained. The module is now marked as complete.' : 'A perfect score is required for professional mastery. Please review and try again.'}
                </p>
                <div style="display: flex; flex-direction: column; gap: 12px;">
                    <button class="btn btn-primary" onclick="app.viewStudentSubject('${this.state.activeSubject.id}')">Return to Course Home</button>
                    ${!passed ? `<button class="btn btn-secondary" onclick="app.startQuiz('${this.state.activeLevel.id}')">Retry Module</button>` : ''}
                </div>
            </div>
        `;
    },

    viewCertificate(subjectId) {
        const subject = this.state.subjects.find(s => s.id === subjectId);
        const container = document.getElementById('dashboard-content');
        const date = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

        container.innerHTML = `
            <div style="margin-bottom: 2rem; display: flex; justify-content: space-between; align-items: center;">
                <button class="btn btn-secondary" onclick="app.renderDashboard()">&larr; Back to Dashboard</button>
                <button class="btn btn-primary" onclick="window.print()">Download / Print Certificate</button>
            </div>
            
            <div class="certificate-container" id="cert-print-area">
                <div class="certificate-inner-border">
                    <div class="cert-corner cert-corner-tl"></div>
                    <div class="cert-corner cert-corner-tr"></div>
                    <div class="cert-corner cert-corner-bl"></div>
                    <div class="cert-corner cert-corner-br"></div>
                    
                    <div class="cert-content">
                        <div class="cert-header">
                            <div class="cert-org">QuizCraft Professional Academy</div>
                            <h1 class="cert-main-title">Certificate of Mastery</h1>
                            <div class="cert-subtitle">Recognizing Academic Excellence & Commitment</div>
                        </div>

                        <div class="cert-body">
                            <p class="cert-award-text">This is to certify that</p>
                            <h2 class="cert-recipient-name">${this.state.user.name}</h2>
                            <p class="cert-award-text">
                                has successfully mastered all modules and satisfied all 
                                requirements for the professional course in
                                <span class="cert-subject-highlight">${subject.name}</span>
                            </p>
                        </div>

                        <div class="cert-footer-wrapper">
                            <div class="cert-sig-block">
                                <div style="font-family: 'Playfair Display'; font-size: 1.5rem;">${date}</div>
                                <div class="cert-sig-line"></div>
                                <div class="cert-sig-title">Date of Completion</div>
                            </div>

                            <div class="cert-seal"></div>

                            <div class="cert-sig-block">
                                <div style="font-family: 'Playfair Display'; font-size: 1.5rem; font-style: italic;">QuizCraft Director</div>
                                <div class="cert-sig-line"></div>
                                <div class="cert-sig-title">Authorized Signature</div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }
};

app.init();
window.app = app;
