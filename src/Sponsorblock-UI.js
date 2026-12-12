import { t } from './i18n/index.js';
import { configRead, configAddChangeListener, segmentTypes } from './config.js';
import './sponsorblock-ui.css';
// Bundled rather than fetched from raw.githubusercontent.com at runtime.
import sponsorBlockIcon from './icons/sponsorblock-icon.png';

class SponsorBlockUI {
    constructor() {
        this.popup = null;
        this.subtitleEl = null;
        this.lastSegments = [];
        this.visible = false;
        this.hasSegments = false;
        configAddChangeListener('uiLanguage', () => {
            if (this.subtitleEl) {
                this.subtitleEl.textContent = t('This video has segments in the database!');
            }
            if (this.popup && this.lastSegments.length > 0) {
                this.updateSegments(this.lastSegments);
            }
        });
    }

    formatTime(seconds) {
        const date = new Date(0);
        date.setSeconds(seconds);
        const timeStr = date.toISOString().substr(11, 8);
        return timeStr.startsWith('00:') ? timeStr.slice(3) : timeStr;
    }

    getSegmentColor(category) {
        if (segmentTypes[category]) {
            const configured = configRead(`${category}Color`);
            if (configured) return configured;
            return segmentTypes[category].color;
        }
        return '#777';
    }

    getCategoryName(category) {
        const names = {
            sponsor: 'Sponsor',
            intro: 'Intermission/Intro',
            outro: 'Endcards/Credits',
            interaction: 'Interaction',
            selfpromo: 'Unpaid/Self Promotion',
            musicofftopic: 'Non-Music Section',
            preview: 'Preview/Recap',
            poi_highlight: 'Highlight',
            filler: 'Filler/Tangents',
            hook: 'Hook/Greetings'
        };
        return t(names[category] || category.charAt(0).toUpperCase() + category.slice(1));
    }

    createPopup() {
        if (this.popup) return this.popup;

        const popup = document.createElement('div');
        popup.className = 'sb-segments-popup';
        popup.setAttribute('tabindex', '-1'); 
        
        const header = document.createElement('div');
        header.className = 'sb-popup-header';
        
        const titleRow = document.createElement('div');
        titleRow.className = 'sb-header-title-row';
        
        const icon = document.createElement('img');
        icon.className = 'sb-header-icon';
        icon.src = sponsorBlockIcon;
        icon.alt = 'SponsorBlock';
        
        const titleText = document.createElement('span');
        titleText.className = 'sb-header-text';
        titleText.textContent = 'SponsorBlock';
        
        titleRow.appendChild(icon);
        titleRow.appendChild(titleText);
        
        const subtitle = document.createElement('div');
        subtitle.className = 'sb-header-subtitle';
        subtitle.textContent = t('This video has segments in the database!');
        this.subtitleEl = subtitle;
        
        header.appendChild(titleRow);
        header.appendChild(subtitle);
        
        const listContainer = document.createElement('div');
        listContainer.className = 'sb-list-container';
        
        popup.appendChild(header);
        popup.appendChild(listContainer);
        document.body.appendChild(popup);
        this.popup = popup;

        return popup;
    }

    updateSegments(segments) {
        if (!this.popup) this.createPopup();
        this.lastSegments = Array.isArray(segments) ? segments : [];
        const container = this.popup.querySelector('.sb-list-container');
        container.textContent = '';

        this.hasSegments = this.lastSegments.length > 0;
        if (!this.hasSegments) {
            this.popup.classList.remove('visible');
            return;
        }

        // Sort segments chronologically by start time
        const sortedSegments = [...this.lastSegments].sort((a, b) => a.segment[0] - b.segment[0]);

        sortedSegments.forEach(segment => {
            const row = document.createElement('div');
            row.className = 'sb-segment-row';
            row.setAttribute('tabindex', '-1'); 
            
            const color = this.getSegmentColor(segment.category);
            const startTime = this.formatTime(segment.segment[0]);
            const endTime = this.formatTime(segment.segment[1]);
            const categoryName = this.getCategoryName(segment.category);

            // Handle Highlights specifically (single timestamp vs range)
            let timeLabel;
            if (segment.category === 'poi_highlight' || segment.category === 'poi') {
                timeLabel = startTime;
            } else {
                timeLabel = `${startTime} – ${endTime}`;
            }

            const leftRow = document.createElement('div');
            leftRow.className = 'sb-row-left';

            const dot = document.createElement('div');
            dot.className = 'sb-segment-dot';
            dot.style.backgroundColor = color;

            const categorySpan = document.createElement('span');
            categorySpan.className = 'sb-segment-category';
            categorySpan.textContent = categoryName;

            leftRow.appendChild(dot);
            leftRow.appendChild(categorySpan);

            const timeSpan = document.createElement('span');
            timeSpan.className = 'sb-segment-time';
            timeSpan.textContent = timeLabel;

            row.appendChild(leftRow);
            row.appendChild(timeSpan);
            
            container.appendChild(row);
        });
			if (this.visible) {
				this.popup.classList.add('visible');
			}
    }

    togglePopup(visible) {
        if (!this.popup) this.createPopup();
        this.visible = visible;
        
        if (this.visible && this.hasSegments) {
            this.popup.classList.add('visible');
        } else {
            this.popup.classList.remove('visible');
        }
    }
}

export default new SponsorBlockUI();