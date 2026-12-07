pipeline {
  agent any

  options {
    skipDefaultCheckout(true)
    timestamps()
    timeout(time: 30, unit: 'MINUTES')
    buildDiscarder(logRotator(numToKeepStr: '20', artifactNumToKeepStr: '10'))
    disableConcurrentBuilds()
  }

  parameters {
    choice(
      name: 'TEST_SUITE',
      choices: ['pr', 'all', 'smoke', 'api', 'ui', 'a11y', 'visual'],
      description: 'Playwright suite to run.'
    )
    string(
      name: 'TEST_SHARD',
      defaultValue: '1/1',
      description: 'Playwright shard in index/count format, for example 1/4.'
    )
  }

environment {
  CI = 'true'
  JENKINS = 'true'
  PATH = "/opt/homebrew/bin:/usr/local/bin:/Applications/Docker.app/Contents/Resources/bin:${env.PATH}"
  COMPOSE_PROJECT_NAME = "playwright-jenkins-${BUILD_NUMBER}"
}

  stages {
    stage('Checkout source') {
      steps {
        checkout scm
      }
    }

    stage('Verify Docker and Docker Compose access') {
      steps {
        script {
          def safeJobName = env.JOB_NAME.toLowerCase().replaceAll(/[^a-z0-9_-]/, '-')
          env.COMPOSE_PROJECT_NAME = "playwright-jenkins-${safeJobName}-${env.BUILD_NUMBER}"
        }
        sh '''
          command -v docker || {
            echo "Docker CLI is not on the Jenkins PATH. Configure the agent PATH or install Docker for the Jenkins service user."
            exit 1
          }
          docker version
          docker compose version
          docker info >/dev/null
        '''
      }
    }

    stage('Build test image') {
      steps {
        sh 'docker compose -p "$COMPOSE_PROJECT_NAME" build tests'
      }
    }

    stage('Run typecheck') {
      steps {
        sh 'docker compose -p "$COMPOSE_PROJECT_NAME" run --rm tests sh -lc "npm run typecheck && npm run lint && npm run format:check"'
      }
    }

    stage('Run Playwright tests') {
      steps {
        script {
          def suiteCommands = [
            pr: "npx playwright test --project=api --project=chromium --project=firefox --project=webkit --grep='@(api|smoke)'",
            all: 'npx playwright test --project=api --project=chromium --project=firefox --project=webkit --project=visual',
            api: 'npx playwright test --project=api',
            smoke: "npx playwright test --grep='@smoke'",
            ui: 'npx playwright test --project=chromium --project=firefox --project=webkit',
            a11y: 'npx playwright test --project=a11y',
            visual: 'npx playwright test --project=visual',
          ]
          if (!(params.TEST_SHARD ==~ /[1-9][0-9]*\/[1-9][0-9]*/)) {
            error('TEST_SHARD must use index/count format, such as 1/4.')
          }
          env.TEST_COMMAND = "${suiteCommands[params.TEST_SUITE]} --shard=${params.TEST_SHARD}"
          def runSuite = {
            sh 'docker compose -p "$COMPOSE_PROJECT_NAME" run --rm tests sh -lc "$TEST_COMMAND"'
          }
          runSuite()
        }
      }
    }

    stage('Run advisory accessibility audit') {
      when {
        expression { params.TEST_SUITE == 'all' }
      }
      steps {
        sh '''
          docker compose -p "$COMPOSE_PROJECT_NAME" run --rm tests \
            npx playwright test --project=a11y --retries=0 --reporter=html,list || {
              echo "Accessibility audit is advisory; inspect the accessibility report."
              true
            }
        '''
      }
    }
  }

  post {
    always {
      junit testResults: 'test-results/junit.xml', allowEmptyResults: true
      archiveArtifacts(
        artifacts: 'playwright-report/**/*,test-results/**/*',
        allowEmptyArchive: true,
        fingerprint: true
      )
      script {
        def cleanupStatus = sh(
          script: 'docker compose -p "$COMPOSE_PROJECT_NAME" down --volumes --remove-orphans',
          returnStatus: true
        )
        if (cleanupStatus != 0) {
          echo "Docker Compose cleanup returned status ${cleanupStatus}."
        }
      }
    }
  }
}
